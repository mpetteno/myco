begin;

-- Catalogue photos use a distinct prefix in the private image bucket. The
-- existing cleanup worker can retire both garden and catalogue uploads.
alter table public.garden_note_images alter column garden_id drop not null,
  add constraint garden_image_scope check ((garden_id is null) = (path like 'catalogue/%'));

alter table public.plant_cultivars add column photo_path text unique references public.garden_note_images(path);
alter table public.products add column photo_path text unique references public.garden_note_images(path);
grant insert (photo_path), update (photo_path) on public.plant_cultivars, public.products to authenticated;

create function public.stage_catalogue_photo(p_image_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  image public.garden_note_images;
  image_path text := 'catalogue/' || p_image_id::text;
begin
  if not exists (select 1 from public.catalogue_administrators where user_id = (select auth.uid())) then
    raise exception 'Only catalogue administrators can upload photos' using errcode = '42501';
  end if;
  insert into public.garden_note_images(path, uploader_id)
  values (image_path, (select auth.uid())) on conflict (path) do nothing;
  select * into image from public.garden_note_images where path = image_path for update;
  if image.uploader_id <> (select auth.uid()) or not (
    image.state = 'attached' or (image.state = 'staged' and image.collect_after > now())
  ) then
    raise exception 'Image upload expired or unavailable' using errcode = 'P4631';
  end if;
  return exists (select 1 from storage.objects where bucket_id = 'garden-note-images' and name = image_path);
end;
$$;

create function public.myco_can_upload_catalogue_photo(p_path text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.garden_note_images i
  where i.path = p_path and i.garden_id is null and i.uploader_id = (select auth.uid())
    and i.state = 'staged' and i.collect_after > now()
    and exists (select 1 from public.catalogue_administrators where user_id = (select auth.uid()))
  for share of i;
  return found;
end;
$$;

create policy catalogue_photo_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'garden-note-images' and name like 'catalogue/%'
    and public.myco_can_upload_catalogue_photo(name));
create policy catalogue_photo_read on storage.objects for select to authenticated
  using ((select auth.uid()) is not null and bucket_id = 'garden-note-images' and name like 'catalogue/%' and (
    exists (select 1 from public.plant_cultivars c where c.photo_path = storage.objects.name)
    or exists (select 1 from public.products p where p.photo_path = storage.objects.name)
  ));

create function public.myco_link_catalogue_photo()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  before_path text;
  after_path text;
begin
  if tg_op <> 'INSERT' then before_path := old.photo_path; end if;
  if tg_op <> 'DELETE' then after_path := new.photo_path; end if;
  if before_path is not distinct from after_path then return null; end if;

  if after_path is not null then
    update public.garden_note_images set state = 'attached', collect_after = null
    where path = after_path and garden_id is null and uploader_id = (select auth.uid())
      and state = 'staged' and collect_after > now()
      and exists (select 1 from storage.objects where bucket_id = 'garden-note-images' and name = after_path);
    if not found then
      raise exception 'Image upload expired or unavailable' using errcode = 'P4631';
    end if;
  end if;

  if before_path is not null then
    update public.garden_note_images set state = 'retired', collect_after = now() where path = before_path;
  end if;
  return null;
end;
$$;

create trigger plant_cultivar_photo after insert or update of photo_path or delete on public.plant_cultivars
  for each row execute function public.myco_link_catalogue_photo();
create trigger product_photo after insert or update of photo_path or delete on public.products
  for each row execute function public.myco_link_catalogue_photo();

-- Save the existing cultivar editor and photo together so a failed attachment
-- rolls back the detail and guidance changes too.
create function public.myco_save_cultivar_editor_photo(
  crop_id uuid, cultivar_id uuid, expected_version bigint, expected_crop_version bigint,
  details jsonb, changes jsonb, p_photo_path text
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if cultivar_id is null then raise exception 'Cultivar required' using errcode = '22023'; end if;
  perform public.myco_save_crop_editor(crop_id, cultivar_id, expected_version, expected_crop_version, details, changes);
  update public.plant_cultivars set photo_path = p_photo_path
  where id = cultivar_id and photo_path is distinct from p_photo_path;
end;
$$;

revoke all on function public.stage_catalogue_photo(uuid), public.myco_can_upload_catalogue_photo(text),
  public.myco_link_catalogue_photo(), public.myco_save_cultivar_editor_photo(uuid,uuid,bigint,bigint,jsonb,jsonb,text)
  from public, anon, authenticated;
grant execute on function public.stage_catalogue_photo(uuid), public.myco_can_upload_catalogue_photo(text),
  public.myco_save_cultivar_editor_photo(uuid,uuid,bigint,bigint,jsonb,jsonb,text) to authenticated;
notify pgrst, 'reload schema';
commit;
