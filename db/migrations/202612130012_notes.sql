-- Notes: dated observations about the garden, a bed, an area, a composter,
-- the seedbed or one of its crops, with an optional photo.
begin;

create table public.garden_notes (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  target_kind text not null,
  target_id text,
  bed_id text,
  -- Kept so the note still says what it was about after the target is gone.
  target_label text,
  observed_on date not null,
  body text not null check (body ~ '[^[:space:]]' and char_length(body) <= 5000),
  category text check (category in ('observation', 'pest', 'growth', 'harvest', 'maintenance')),
  photo_path text unique references public.photo_uploads(path),
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_request_id uuid not null,
  constraint garden_notes_target_shape check (coalesce(case
    when target_kind in ('garden', 'seedbed') then target_id is null and bed_id is null and target_label is null
    when target_kind in ('bed', 'composter', 'seedbed_crop') then target_id <> '' and bed_id is null
      and char_length(target_label) between 1 and 300
    when target_kind = 'area' then target_id <> '' and bed_id <> '' and char_length(target_label) between 1 and 300
  end, false))
);
create index garden_notes_feed_idx on public.garden_notes(garden_id, observed_on desc, created_at desc, id desc);
create index garden_notes_target_idx on public.garden_notes(garden_id, target_kind, target_id, bed_id);

alter table public.garden_notes enable row level security;
create policy garden_notes_read on public.garden_notes for select to authenticated
  using (exists (select 1 from public.gardens g where g.id = garden_id));
grant select on public.garden_notes to authenticated;

-- A photo nobody refers to any more is left for cleanup.
create function private.retire_note_photo() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.photo_path is not null and (tg_op = 'DELETE' or old.photo_path is distinct from new.photo_path) then
    perform private.retire_photo(old.photo_path);
  end if;
  return null;
end;
$$;
create trigger garden_notes_retire_photo after delete or update of photo_path on public.garden_notes
for each row execute function private.retire_note_photo();

-- Reserves the path of a note photo before its upload.
create function public.stage_note_photo(p_garden_id uuid, p_photo_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_garden(p_garden_id);
  return private.stage_photo(p_garden_id::text || '/' || p_photo_id::text, p_garden_id);
end;
$$;

-- Storage accepts a note photo from the person who staged it, while they can
-- still open the garden; a photo can be read while a readable note uses it.
create function private.can_upload_note_photo(p_path text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.photo_uploads u
  where u.path = p_path and u.uploader_id = (select auth.uid())
    and u.state = 'staged' and u.collect_after > now()
    and exists (select 1 from public.gardens g where g.id = u.garden_id
      and (g.owner_id = (select auth.uid()) or exists (select 1 from public.garden_members m
        where m.garden_id = g.id and m.user_id = (select auth.uid()))))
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
create function public.save_garden_note(
  p_garden_id uuid, p_id uuid, p_expected_revision integer, p_request_id uuid,
  p_target_kind text, p_target_id text, p_bed_id text, p_target_label text,
  p_observed_on date, p_time_zone text, p_body text, p_category text, p_photo_path text
) returns public.garden_notes
language plpgsql security definer set search_path = '' as $$
declare
  note public.garden_notes;
  scene jsonb;
  bed jsonb;
  target_found boolean;
  target_changed boolean;
  today date := (now() at time zone p_time_zone)::date;
begin
  perform private.lock_garden(p_garden_id);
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
    -- A crop with seedlings in the seedbed today.
    select coalesce(sum((change->>'sown')::bigint - (change->>'transplanted')::bigint
      - (change->>'lost')::bigint - (change->>'discarded')::bigint), 0) > 0
    into target_found
    from public.garden_seedbed_events e
    cross join lateral jsonb_array_elements(e.changes) change
    where e.garden_id = p_garden_id and e.deleted_at is null and e.event_date <= today
      and private.seedbed_crop_key(change->'plant') = p_target_id;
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
      observed_on, body, category, photo_path, last_request_id)
    values (p_id, p_garden_id, p_target_kind, p_target_id, p_bed_id, p_target_label,
      p_observed_on, btrim(p_body), p_category, p_photo_path, p_request_id)
    returning * into note;
  else
    update public.garden_notes set target_kind = p_target_kind, target_id = p_target_id, bed_id = p_bed_id,
      target_label = p_target_label, observed_on = p_observed_on, body = btrim(p_body), category = p_category,
      photo_path = p_photo_path, revision = revision + 1, updated_at = now(), last_request_id = p_request_id
    where id = p_id returning * into note;
  end if;
  return note;
end;
$$;

create function public.delete_garden_note(p_garden_id uuid, p_id uuid, p_expected_revision integer) returns void
language plpgsql security definer set search_path = '' as $$
declare current_revision integer;
begin
  perform private.lock_garden(p_garden_id);
  select revision into current_revision from public.garden_notes where garden_id = p_garden_id and id = p_id;
  if not found then return; end if;
  if current_revision is distinct from p_expected_revision then
    raise exception 'Note revision changed' using errcode = '40001';
  end if;
  delete from public.garden_notes where id = p_id;
end;
$$;

grant execute on function
  public.stage_note_photo(uuid, uuid),
  public.save_garden_note(uuid, uuid, integer, uuid, text, text, text, text, date, text, text, text, text),
  public.delete_garden_note(uuid, uuid, integer)
to authenticated;

commit;
