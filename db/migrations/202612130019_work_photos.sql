-- Work photos: the photos of an activity done, or of a record no activity stands
-- for, added or taken away after the work was recorded, and the final photos of a
-- day of work.
--
-- Photos sent with the work itself are kept by the function that records it
-- (private.add_work_photos, see the records migration). The tables are in the
-- garden_tables migration. The path is reserved with stage_note_photo and the
-- upload is that of a note's photo: both are photos of a garden.

create trigger garden_work_photos_retire_photo after delete on public.garden_work_photos
for each row execute function private.retire_note_photo();
create trigger garden_day_photos_retire_photo after delete on public.garden_day_photos
for each row execute function private.retire_note_photo();

-- A photo can be read while readable work, or a readable day, uses it.
create policy work_photo_read on storage.objects for select to authenticated
  using (bucket_id = 'garden-note-images' and exists (
    select 1 from public.garden_work_photos w where w.photo_path = name));
create policy day_photo_read on storage.objects for select to authenticated
  using (bucket_id = 'garden-note-images' and exists (
    select 1 from public.garden_day_photos d where d.photo_path = name));

-- Makes these the photos of the work, in this order. The caller names the photos
-- it saw, so two people do not overwrite each other's; photos already so are
-- answered as saved, so a retry is safe. The work itself does not change.
create function public.save_garden_work_photos(
  p_garden_id uuid, p_activity_id uuid, p_record_id uuid, p_expected_paths text[], p_photo_paths text[]
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  current_paths text[];
begin
  perform private.lock_garden(p_garden_id);
  if num_nonnulls(p_activity_id, p_record_id) <> 1 or p_photo_paths is null then
    raise exception 'Choose the work and its photos' using errcode = '22023';
  end if;
  if not private.work_takes_photo(p_garden_id, p_activity_id, p_record_id) then
    raise exception 'Work unavailable' using errcode = 'P0002';
  end if;
  select coalesce(array_agg(photo_path order by photo_order), '{}') into current_paths
    from public.garden_work_photos where activity_id = p_activity_id or record_id = p_record_id;
  if current_paths = p_photo_paths then return; end if;
  if current_paths is distinct from p_expected_paths then
    raise exception 'The photos changed' using errcode = '40001';
  end if;
  delete from public.garden_work_photos where photo_path = any (current_paths) and photo_path <> all (p_photo_paths);
  update public.garden_work_photos set photo_order = array_position(p_photo_paths, photo_path)
    where photo_path = any (current_paths);
  perform private.add_work_photo(p_garden_id, p_activity_id, p_record_id, photo.path, photo.n)
    from unnest(p_photo_paths) with ordinality as photo(path, n) where photo.path <> all (current_paths);
end;
$$;

-- Whether work was done on the day: anywhere in the garden or, for a bed, on it or
-- on the whole garden.
create function private.day_takes_photo(p_garden_id uuid, p_day date, p_bed_id text) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.garden_activities a
      where a.garden_id = p_garden_id and a.status = 'completed' and a.completed_date = p_day
        and (p_bed_id is null or coalesce(a.bed_id, '') in ('', p_bed_id)))
    or exists (select 1 from public.garden_records r
      where r.garden_id = p_garden_id and r.deleted_at is null and r.record_date = p_day
        and (p_bed_id is null or coalesce(r.bed_id, '') in ('', p_bed_id)))
$$;

-- Keeps a photo as the day's, in this place. The caller has uploaded it.
create function private.add_day_photo(
  p_garden_id uuid, p_day date, p_bed_id text, p_photo_path text, p_photo_order bigint
) returns void
language plpgsql set search_path = '' as $$
begin
  perform private.attach_photo(p_photo_path, p_garden_id);
  insert into public.garden_day_photos(photo_path, garden_id, day, bed_id, photo_order)
  values (p_photo_path, p_garden_id, p_day, p_bed_id, p_photo_order);
end;
$$;

-- Makes these the final photos of a day, in this order: of the whole garden, or of
-- the bed `p_bed_id`. As above, the caller names the photos it saw. A day keeps its
-- photos when its work is deleted or moved to another day; it then takes no new ones.
create function public.save_garden_day_photos(
  p_garden_id uuid, p_day date, p_bed_id text, p_expected_paths text[], p_photo_paths text[]
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  current_paths text[];
begin
  perform private.lock_garden(p_garden_id);
  if p_day is null or p_photo_paths is null then
    raise exception 'Choose the day and its photos' using errcode = '22023';
  end if;
  select coalesce(array_agg(photo_path order by photo_order), '{}') into current_paths
    from public.garden_day_photos
    where garden_id = p_garden_id and day = p_day and bed_id is not distinct from p_bed_id;
  if current_paths = p_photo_paths then return; end if;
  if current_paths is distinct from p_expected_paths then
    raise exception 'The photos changed' using errcode = '40001';
  end if;
  if not p_photo_paths <@ current_paths and not private.day_takes_photo(p_garden_id, p_day, p_bed_id) then
    raise exception 'Work unavailable' using errcode = 'P0002';
  end if;
  delete from public.garden_day_photos where photo_path = any (current_paths) and photo_path <> all (p_photo_paths);
  update public.garden_day_photos set photo_order = array_position(p_photo_paths, photo_path)
    where photo_path = any (current_paths);
  perform private.add_day_photo(p_garden_id, p_day, p_bed_id, photo.path, photo.n)
    from unnest(p_photo_paths) with ordinality as photo(path, n) where photo.path <> all (current_paths);
end;
$$;

grant execute on function public.save_garden_work_photos(uuid, uuid, uuid, text[], text[]),
  public.save_garden_day_photos(uuid, date, text, text[], text[]) to authenticated;
