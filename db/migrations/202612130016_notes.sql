-- Notes: dated observations about the garden, a bed, an area, a composter,
-- the seedbed or one of its crops, with an optional photo.
--
-- Its table is in the garden_tables migration.

-- A photo nobody refers to any more is left for cleanup. With its own rights: when an account is
-- deleted its notes go too, and Supabase's Auth, which deletes it, may use nothing of the app.
create function private.retire_note_photo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.photo_path is not null and (tg_op = 'DELETE' or old.photo_path is distinct from new.photo_path) then
    perform private.retire_photo(old.photo_path);
  end if;
  return null;
end;
$$;
create trigger garden_notes_retire_photo after delete or update of photo_path on public.garden_notes
for each row execute function private.retire_note_photo();

-- Reserves the path of a photo of the garden before its upload, for a note or for work done.
create function public.stage_note_photo(p_garden_id uuid, p_photo_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_garden(p_garden_id);
  return private.stage_photo(p_garden_id::text || '/' || p_photo_id::text, p_garden_id);
end;
$$;

-- Storage accepts a photo of a garden from the person who staged it, while they can
-- still open the garden; a photo can be read while a readable note uses it, and
-- one of work as the work_photos migration says.
create function private.can_upload_note_photo(p_path text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.photo_uploads u
  where u.path = p_path and u.uploader_id = (select auth.uid())
    and u.state = 'staged' and u.collect_after > now()
    and u.garden_id = any (array(select private.my_garden_ids()))
  for share of u;
  return found;
end;
$$;
grant execute on function private.can_upload_note_photo(text) to authenticated;

create policy note_photo_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'garden-note-images' and private.can_upload_note_photo(name));
create policy note_photo_read on storage.objects for select to authenticated
  using (bucket_id = 'garden-note-images' and exists (
    select 1 from public.garden_notes n where n.photo_path = name));

-- Adds or changes a note. The target must exist in the garden as recorded
-- today; a note whose target has since gone can still be edited, but not moved.
-- A note of another garden is not the caller's (42501), and a deleted note is
-- gone (P0002), also for a late retry of the request that created it.
create function public.save_garden_note(
  p_garden_id uuid, p_id uuid, p_expected_version bigint, p_request_id uuid,
  p_target_kind text, p_target_id text, p_bed_id text, p_target_label text,
  p_observed_on date, p_time_zone text, p_body text, p_category text, p_photo_path text
) returns public.garden_notes
language plpgsql security definer set search_path = '' as $$
declare
  note public.garden_notes;
  request_hash text;
  scene jsonb;
  bed jsonb;
  target_found boolean;
  target_changed boolean;
  today date;
  deleted_from uuid;
begin
  perform private.lock_garden(p_garden_id);
  select * into note from public.garden_notes where id = p_id;
  if not found then
    select garden_id into deleted_from from public.garden_note_deletions where id = p_id;
  end if;
  if coalesce(note.garden_id, deleted_from) <> p_garden_id then
    raise exception 'Note unavailable' using errcode = '42501';
  end if;
  if deleted_from is not null then raise exception 'Note was deleted' using errcode = 'P0002'; end if;
  request_hash := private.request_hash(jsonb_build_array(p_target_kind, p_target_id, p_bed_id, p_target_label,
    p_observed_on, btrim(p_body), p_category, p_photo_path));
  if private.replayed(p_request_id, request_hash, note.last_request_id, note.last_request_actor,
    note.last_request_hash) then return note; end if;
  if note.version is distinct from p_expected_version then
    raise exception 'Note changed' using errcode = '40001';
  end if;
  if p_request_id is null or p_observed_on is null
    or p_observed_on not between date '0001-01-01' and date '9999-12-31' then
    raise exception 'Invalid observation date or request' using errcode = '22023';
  end if;
  perform private.check_not_future(p_observed_on, p_time_zone);
  today := private.today_in(p_time_zone);

  target_changed := note.id is null or (note.target_kind, note.target_id, note.bed_id)
    is distinct from (p_target_kind, p_target_id, p_bed_id);
  if p_target_kind = 'seedbed_crop' then
    -- A crop with seedlings in the seedbed today.
    select coalesce(sum((change->>'sown')::bigint - (change->>'transplanted')::bigint
      - (change->>'lost')::bigint - (change->>'discarded')::bigint), 0) > 0
    into target_found
    from public.garden_seedbed_events e
    cross join lateral jsonb_array_elements(e.changes) change
    where e.garden_id = p_garden_id and e.deleted_at is null and e.event_date <= today
      and private.seedbed_crop_key(change->'crop') = p_target_id;
  elsif p_target_kind not in ('garden', 'seedbed') then
    scene := (private.latest_record(p_garden_id, today)).scene;
    bed := private.scene_bed(scene, case when p_target_kind = 'area' then p_bed_id else p_target_id end);
    target_found := case p_target_kind
      when 'bed' then bed is not null
      when 'composter' then exists (
        select 1 from jsonb_array_elements(scene->'composters') item where item->>'id' = p_target_id)
      when 'area' then exists (
        select 1 from jsonb_array_elements(private.bed_areas(bed)) item where item->>'id' = p_target_id)
      else false
    end;
  end if;
  if target_found is false then
    if target_changed then raise exception 'Note target is unavailable' using errcode = 'P4630'; end if;
    p_target_label := note.target_label;
  end if;

  if p_photo_path is not null and p_photo_path is distinct from note.photo_path then
    perform private.attach_photo(p_photo_path, p_garden_id);
  end if;

  if note.id is null then
    insert into public.garden_notes(id, garden_id, target_kind, target_id, bed_id, target_label,
      observed_on, body, category, photo_path, author_id, last_request_id, last_request_actor, last_request_hash)
    values (p_id, p_garden_id, p_target_kind, p_target_id, p_bed_id, p_target_label,
      p_observed_on, btrim(p_body), p_category, p_photo_path, (select auth.uid()), p_request_id, (select auth.uid()),
      request_hash)
    returning * into note;
  else
    update public.garden_notes set target_kind = p_target_kind, target_id = p_target_id, bed_id = p_bed_id,
      target_label = p_target_label, observed_on = p_observed_on, body = btrim(p_body), category = p_category,
      photo_path = p_photo_path, version = version + 1, last_request_id = p_request_id,
      last_request_actor = (select auth.uid()), last_request_hash = request_hash
    where id = p_id returning * into note;
  end if;
  return note;
end;
$$;

create function public.delete_garden_note(p_garden_id uuid, p_id uuid, p_expected_version bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare current_version bigint;
begin
  perform private.lock_garden(p_garden_id);
  select version into current_version from public.garden_notes where garden_id = p_garden_id and id = p_id;
  if not found then return; end if;
  if current_version is distinct from p_expected_version then
    raise exception 'Note changed' using errcode = '40001';
  end if;
  delete from public.garden_notes where id = p_id;
  insert into public.garden_note_deletions(id, garden_id) values (p_id, p_garden_id);
end;
$$;

grant execute on function
  public.stage_note_photo(uuid, uuid),
  public.save_garden_note(uuid, uuid, bigint, uuid, text, text, text, text, date, text, text, text, text),
  public.delete_garden_note(uuid, uuid, bigint)
to authenticated;
