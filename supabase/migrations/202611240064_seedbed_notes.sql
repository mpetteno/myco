begin;

alter table public.garden_notes drop constraint garden_notes_check,
  add constraint garden_notes_target_shape check (coalesce(case
    when target_kind in ('garden','seedbed') then target_id is null and bed_id is null and target_label is null
    when target_kind in ('bed','composter','seedbed_crop') then
      target_id <> '' and bed_id is null and char_length(target_label) between 1 and 300
    when target_kind = 'area' then target_id <> '' and bed_id <> '' and char_length(target_label) between 1 and 300
  end, false));

create or replace function public.save_garden_note(
  p_garden_id uuid, p_id uuid, p_expected_revision integer, p_request_id uuid,
  p_target_kind text, p_target_id text, p_bed_id text, p_target_label text,
  p_observed_on date, p_time_zone text, p_body text, p_category text, p_image_path text
) returns public.garden_notes language plpgsql security definer set search_path = '' as $$
declare
  note public.garden_notes;
  scene jsonb;
  bed jsonb;
  target_found boolean;
  target_changed boolean;
  today date := (now() at time zone p_time_zone)::date;
begin
  perform public.myco_activity_garden(p_garden_id);
  select * into note from public.garden_notes where id = p_id and garden_id = p_garden_id;
  if note.last_request_id = p_request_id then return note; end if;
  if note.revision is distinct from p_expected_revision then
    raise exception 'Note revision changed' using errcode = '40001';
  end if;
  if p_request_id is null or p_observed_on is null or today is null or p_observed_on > today
    or p_observed_on < date '0001-01-01' then
    raise exception 'Invalid observation date or request' using errcode = '22023';
  end if;

  target_changed := note.id is null or (note.target_kind, note.target_id, note.bed_id)
    is distinct from (p_target_kind, p_target_id, p_bed_id);
  if p_target_kind = 'seedbed_crop' then
    select coalesce(sum((change->>'sown')::bigint - (change->>'transplanted')::bigint
      - (change->>'lost')::bigint - (change->>'discarded')::bigint), 0) > 0
    into target_found
    from public.garden_seedbed_events e
    cross join lateral jsonb_array_elements(e.changes) change
    where e.garden_id = p_garden_id and e.deleted_at is null and e.event_date <= today
      and public.myco_seedbed_crop_key(change->'plant') = p_target_id;
  elsif p_target_kind not in ('garden','seedbed') then
    select coalesce(display_snapshot, snapshot) into scene from public.garden_layout_events
    where garden_id = p_garden_id and deleted_at is null and event_date <= today
    order by event_date desc, event_order desc limit 1;

    select item into bed from jsonb_array_elements(scene->'beds') item
    where item->>'id' = (case when p_target_kind = 'area' then p_bed_id else p_target_id end);
    target_found := case p_target_kind
      when 'bed' then bed is not null
      when 'composter' then exists (
        select 1 from jsonb_array_elements(scene->'composters') item where item->>'id' = p_target_id
      )
      when 'area' then exists (
        select 1 from jsonb_array_elements(coalesce(bed#>'{areaPlan,areas}',
          coalesce(bed#>'{plantingPlan,areas}', '[]'::jsonb) || coalesce(bed#>'{mulchPlan,areas}', '[]'::jsonb))) item
        where item->>'id' = p_target_id
      )
      else false
    end;
  end if;
  if target_found is false then
    if target_changed then raise exception 'Note target is unavailable' using errcode = 'P4630'; end if;
    p_target_label := note.target_label;
  end if;

  if p_image_path is not null and p_image_path is distinct from note.image_path then
    update public.garden_note_images set state = 'attached', collect_after = null
    where path = p_image_path and garden_id = p_garden_id and uploader_id = (select auth.uid())
      and state = 'staged' and collect_after > now() and exists (
        select 1 from storage.objects where bucket_id = 'garden-note-images' and name = p_image_path
      );
    if not found then raise exception 'Image upload expired or unavailable' using errcode = 'P4631'; end if;
  end if;

  if note.id is null then
    insert into public.garden_notes(id, garden_id, target_kind, target_id, bed_id, target_label,
      observed_on, body, category, image_path, last_request_id)
    values (p_id, p_garden_id, p_target_kind, p_target_id, p_bed_id, p_target_label,
      p_observed_on, btrim(p_body), p_category, p_image_path, p_request_id)
    returning * into note;
  else
    update public.garden_notes set target_kind = p_target_kind, target_id = p_target_id, bed_id = p_bed_id,
      target_label = p_target_label, observed_on = p_observed_on, body = btrim(p_body), category = p_category,
      image_path = p_image_path, revision = revision + 1, updated_at = now(), last_request_id = p_request_id
    where id = p_id returning * into note;
  end if;
  return note;
end;
$$;

notify pgrst, 'reload schema';
commit;
