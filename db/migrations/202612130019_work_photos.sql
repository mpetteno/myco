-- Work photos: the photo of an activity done, or of a record no activity stands
-- for, added, replaced or taken away after the work was recorded.
--
-- A photo sent with the work itself is kept by the function that records it
-- (private.add_work_photo, see the records migration). Its table is in the
-- garden_tables migration. The path is reserved with stage_note_photo and the
-- upload is that of a note's photo: both are photos of a garden.

create trigger garden_work_photos_retire_photo after delete on public.garden_work_photos
for each row execute function private.retire_note_photo();

-- A photo can be read while readable work uses it.
create policy work_photo_read on storage.objects for select to authenticated
  using (bucket_id = 'garden-note-images' and exists (
    select 1 from public.garden_work_photos w where w.photo_path = name));

-- Gives the work the photo `p_photo_path`, or none. The caller names the photo it
-- saw, so two people do not overwrite each other's; a photo already there is
-- answered as saved, so a retry is safe. The work itself does not change.
create function public.save_garden_work_photo(
  p_garden_id uuid, p_activity_id uuid, p_record_id uuid, p_expected_path text, p_photo_path text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  current_path text;
begin
  perform private.lock_garden(p_garden_id);
  if num_nonnulls(p_activity_id, p_record_id) <> 1 then
    raise exception 'Choose the work of the photo' using errcode = '22023';
  end if;
  if not private.work_takes_photo(p_garden_id, p_activity_id, p_record_id) then
    raise exception 'Work unavailable' using errcode = 'P0002';
  end if;
  select photo_path into current_path from public.garden_work_photos
    where activity_id = p_activity_id or record_id = p_record_id;
  if current_path is not distinct from p_photo_path then return; end if;
  if current_path is distinct from p_expected_path then
    raise exception 'The photo changed' using errcode = '40001';
  end if;
  delete from public.garden_work_photos where photo_path = current_path;
  perform private.add_work_photo(p_garden_id, p_activity_id, p_record_id, p_photo_path);
end;
$$;

grant execute on function public.save_garden_work_photo(uuid, uuid, uuid, text, text) to authenticated;
