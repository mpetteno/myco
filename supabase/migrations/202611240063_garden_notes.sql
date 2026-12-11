begin;

-- Keep upload records after garden deletion so the Storage API can remove the files.
create table public.garden_note_images (
  path text primary key,
  garden_id uuid not null,
  uploader_id uuid not null,
  state text not null default 'staged' check (state in ('staged','attached','retired','cleaned')),
  collect_after timestamptz default (now() + interval '1 day')
);
create index garden_note_images_cleanup on public.garden_note_images(collect_after) where collect_after is not null;
create index garden_note_images_garden on public.garden_note_images(garden_id);
alter table public.garden_note_images enable row level security;
revoke all on public.garden_note_images from public, anon, authenticated;

create table public.garden_notes (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  target_kind text not null,
  target_id text,
  bed_id text,
  target_label text,
  observed_on date not null,
  body text not null check (body ~ '[^[:space:]]' and char_length(body) <= 5000),
  category text check (category in ('observation','pest','growth','harvest','maintenance')),
  image_path text unique references public.garden_note_images(path),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revision integer not null default 1,
  last_request_id uuid not null,
  check (coalesce(case target_kind
    when 'garden' then target_id is null and bed_id is null and target_label is null
    when 'bed' then target_id <> '' and bed_id is null and char_length(target_label) between 1 and 300
    when 'area' then target_id <> '' and bed_id <> '' and char_length(target_label) between 1 and 300
    when 'composter' then target_id <> '' and bed_id is null and char_length(target_label) between 1 and 300
  end, false))
);
create index garden_notes_feed on public.garden_notes(garden_id, observed_on desc, created_at desc, id desc);
create index garden_notes_target on public.garden_notes(garden_id, target_kind, target_id, bed_id);
alter table public.garden_notes enable row level security;
revoke all on public.garden_notes from public, anon, authenticated;
grant select on public.garden_notes to authenticated;
create policy garden_notes_read on public.garden_notes for select to authenticated
  using (exists (select 1 from public.gardens g where g.id = garden_id));

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('garden-note-images', 'garden-note-images', false, 10485760, array['image/jpeg','image/png','image/webp']);

-- For uploads, lock the staging row so cleanup cannot retire it mid-insert.
create function public.myco_can_upload_note_image(p_path text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.garden_note_images i
  where i.path = p_path and i.uploader_id = (select auth.uid())
    and i.state = 'staged' and i.collect_after > now()
    and exists (select 1 from public.gardens g where g.id = i.garden_id
      and (g.owner_id = (select auth.uid()) or exists (select 1 from public.garden_members m
        where m.garden_id = g.id and m.user_id = (select auth.uid()))))
  for share of i;
  return found;
end;
$$;
revoke all on function public.myco_can_upload_note_image(text) from public, anon, authenticated;
grant execute on function public.myco_can_upload_note_image(text) to authenticated;
create policy garden_note_images_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'garden-note-images' and public.myco_can_upload_note_image(name));
create policy garden_note_images_read on storage.objects for select to authenticated
  using (bucket_id = 'garden-note-images' and exists (
    select 1 from public.garden_notes n where n.image_path = name
  ));

create function public.stage_garden_note_image(p_garden_id uuid, p_image_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  image public.garden_note_images;
  image_path text := p_garden_id::text || '/' || p_image_id::text;
begin
  perform public.myco_activity_garden(p_garden_id);
  insert into public.garden_note_images(path, garden_id, uploader_id)
  values (image_path, p_garden_id, (select auth.uid())) on conflict (path) do nothing;
  select * into image from public.garden_note_images where path = image_path for update;
  if image.uploader_id <> (select auth.uid()) or not (
    image.state = 'attached' or (image.state = 'staged' and image.collect_after > now())
  ) then
    raise exception 'Image upload expired or unavailable' using errcode = 'P4631';
  end if;
  return exists (select 1 from storage.objects where bucket_id = 'garden-note-images' and name = image_path);
end;
$$;

create function public.save_garden_note(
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
  if p_target_kind <> 'garden' then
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
    if target_changed and not target_found then
      raise exception 'Note target is unavailable' using errcode = 'P4630';
    end if;
    if not target_found then p_target_label := note.target_label; end if;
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

create function public.delete_garden_note(p_garden_id uuid, p_id uuid, p_expected_revision integer)
returns void language plpgsql security definer set search_path = '' as $$
declare current_revision integer;
begin
  perform public.myco_activity_garden(p_garden_id);
  select revision into current_revision from public.garden_notes where garden_id = p_garden_id and id = p_id;
  if not found then return; end if;
  if current_revision is distinct from p_expected_revision then
    raise exception 'Note revision changed' using errcode = '40001';
  end if;
  delete from public.garden_notes where id = p_id;
end;
$$;

create function public.myco_retire_note_image()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.image_path is not null and (tg_op = 'DELETE' or old.image_path is distinct from new.image_path) then
    update public.garden_note_images set state = 'retired', collect_after = now() where path = old.image_path;
  end if;
  return null;
end;
$$;
create trigger garden_note_retire_image after update of image_path or delete on public.garden_notes
  for each row execute function public.myco_retire_note_image();

-- A worker claims a bounded batch before using the Storage API. Failed or
-- interrupted removals become eligible again after the lease expires.
create function public.claim_garden_note_images()
returns setof text language sql security definer set search_path = '' as $$
  with batch as (
    select path from public.garden_note_images where collect_after <= now()
      order by collect_after, path limit 100 for update skip locked
  )
  update public.garden_note_images i set state = 'retired', collect_after = now() + interval '15 minutes'
  from batch where i.path = batch.path returning i.path;
$$;
create function public.finish_garden_note_images(p_paths text[])
returns void language sql security definer set search_path = '' as $$
  update public.garden_note_images set state = 'cleaned', collect_after = null
  where path = any(p_paths) and state = 'retired';
$$;

revoke all on function public.stage_garden_note_image(uuid,uuid),
  public.save_garden_note(uuid,uuid,integer,uuid,text,text,text,text,date,text,text,text,text),
  public.delete_garden_note(uuid,uuid,integer), public.myco_retire_note_image(),
  public.claim_garden_note_images(), public.finish_garden_note_images(text[]) from public, anon, authenticated;
grant execute on function public.stage_garden_note_image(uuid,uuid),
  public.save_garden_note(uuid,uuid,integer,uuid,text,text,text,text,date,text,text,text,text),
  public.delete_garden_note(uuid,uuid,integer) to authenticated;
grant execute on function public.claim_garden_note_images(), public.finish_garden_note_images(text[]) to service_role;
notify pgrst, 'reload schema';
commit;
