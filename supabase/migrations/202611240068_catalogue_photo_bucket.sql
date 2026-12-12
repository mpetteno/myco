begin;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('catalogue-images', 'catalogue-images', false, 10485760, array['image/jpeg','image/png','image/webp']);

alter policy catalogue_photo_upload on storage.objects
  with check (bucket_id = 'catalogue-images' and name like 'catalogue/%'
    and public.myco_can_upload_catalogue_photo(name));

-- Keep saved photos readable while the cleanup job moves them through the Storage API.
alter policy catalogue_photo_read on storage.objects
  using ((select auth.uid()) is not null
    and bucket_id in ('garden-note-images', 'catalogue-images') and name like 'catalogue/%' and (
      exists (select 1 from public.plant_cultivars c where c.photo_path = storage.objects.name)
      or exists (select 1 from public.products p where p.photo_path = storage.objects.name)
    ));

create or replace function public.myco_can_upload_catalogue_photo(p_path text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.garden_note_images i
  where i.path = p_path and i.garden_id is null and i.uploader_id = (select auth.uid())
    and i.state = 'staged' and i.collect_after > now()
    and exists (select 1 from public.catalogue_administrators where user_id = (select auth.uid()))
    and not exists (select 1 from storage.objects where bucket_id = 'garden-note-images' and name = p_path)
  for share of i;
  return found;
end;
$$;

create or replace function public.stage_catalogue_photo(p_image_id uuid)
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
  return exists (select 1 from storage.objects
    where bucket_id in ('garden-note-images', 'catalogue-images') and name = image_path);
end;
$$;

create or replace function public.myco_link_catalogue_photo()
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
      and exists (select 1 from storage.objects
        where bucket_id in ('garden-note-images', 'catalogue-images') and name = after_path);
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

create function public.list_legacy_catalogue_photos()
returns setof text language sql stable security definer set search_path = '' as $$
  select i.path from storage.objects o
  join public.garden_note_images i on i.path = o.name
  where o.bucket_id = 'garden-note-images' and o.name like 'catalogue/%'
    and i.garden_id is null and i.state = 'attached'
  order by i.path limit 10;
$$;

-- A cleanup worker from before the split may still acknowledge its legacy-bucket removal.
create or replace function public.finish_garden_note_images(p_paths text[])
returns void language sql security definer set search_path = '' as $$
  update public.garden_note_images i set state = 'cleaned', collect_after = null
  where i.path = any(p_paths) and i.state = 'retired' and not exists (
    select 1 from storage.objects o where o.name = i.path
      and (o.bucket_id = 'garden-note-images' or (i.garden_id is null and o.bucket_id = 'catalogue-images'))
  );
$$;

revoke all on function public.list_legacy_catalogue_photos() from public, anon, authenticated;
grant execute on function public.list_legacy_catalogue_photos() to service_role;
notify pgrst, 'reload schema';
commit;
