-- Photo uploads: one row per file in Storage, for garden and catalogue photos.
--
-- A photo is staged before its upload, attached when a note or catalogue entry
-- starts to use it and retired when nothing uses it any more. The cleanup-photos
-- Edge Function removes staged files that were never attached and retired files,
-- and the row goes with its file.
--
--   garden-note-images   <garden id>/<photo id>   readable while a note or work uses it
--   catalogue-images     catalogue/<photo id>     readable while an entry uses it

create table public.photo_uploads (
  path text primary key,
  -- Null for catalogue photos. Not a foreign key: the row outlives a deleted
  -- garden until its file has been removed.
  garden_id uuid,
  uploader_id uuid not null,
  state text not null default 'staged' check (state in ('staged', 'attached', 'retired')),
  -- When cleanup may remove the file; null exactly while the photo is in use.
  collect_after timestamptz default (now() + interval '1 day'),
  constraint photo_uploads_scope check ((garden_id is null) = (path like 'catalogue/%')),
  constraint photo_uploads_collection check ((state = 'attached') = (collect_after is null))
);
create index photo_uploads_cleanup_idx on public.photo_uploads(collect_after) where collect_after is not null;
alter table public.photo_uploads enable row level security;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types) values
  ('garden-note-images', 'garden-note-images', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('catalogue-images', 'catalogue-images', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create function private.photo_bucket(p_path text) returns text
language sql immutable set search_path = '' as $$
  select case when p_path like 'catalogue/%' then 'catalogue-images' else 'garden-note-images' end
$$;

-- Shared tail of the staging functions: the caller's upload must still be
-- usable. Returns whether the file is already in Storage, so a retry after a
-- lost response does not upload it twice.
create function private.stage_photo(p_path text, p_garden_id uuid) returns boolean
language plpgsql set search_path = '' as $$
declare
  upload public.photo_uploads;
begin
  insert into public.photo_uploads(path, garden_id, uploader_id)
  values (p_path, p_garden_id, (select auth.uid())) on conflict (path) do nothing;
  select * into upload from public.photo_uploads where path = p_path for update;
  if upload.uploader_id <> (select auth.uid()) or not (
    upload.state = 'attached' or (upload.state = 'staged' and upload.collect_after > now())
  ) then
    raise exception 'Image upload expired or unavailable' using errcode = 'P4631';
  end if;
  return exists (select 1 from storage.objects
    where bucket_id = private.photo_bucket(p_path) and name = p_path);
end;
$$;

-- Marks the caller's staged, uploaded photo as in use.
create function private.attach_photo(p_path text, p_garden_id uuid) returns void
language plpgsql set search_path = '' as $$
begin
  update public.photo_uploads set state = 'attached', collect_after = null
  where path = p_path and garden_id is not distinct from p_garden_id
    and uploader_id = (select auth.uid()) and state = 'staged' and collect_after > now()
    and exists (select 1 from storage.objects
      where bucket_id = private.photo_bucket(p_path) and name = p_path);
  if not found then
    raise exception 'Image upload expired or unavailable' using errcode = 'P4631';
  end if;
end;
$$;

-- A staged photo is left alone: it expires on its own.
create function private.retire_photo(p_path text) returns void
language sql set search_path = '' as $$
  update public.photo_uploads set state = 'retired', collect_after = now()
  where path = p_path and state = 'attached';
$$;

-- Cleanup, called by the Edge Function with the service role. A claimed batch
-- becomes claimable again after 15 minutes if the run did not finish it.
create function public.claim_expired_photos() returns setof text
language sql security definer set search_path = '' as $$
  with batch as (
    select path from public.photo_uploads where collect_after <= now()
    order by collect_after, path limit 100 for update skip locked
  )
  update public.photo_uploads u set state = 'retired', collect_after = now() + interval '15 minutes'
  from batch where u.path = batch.path returning u.path;
$$;

-- Forgets the claimed photos whose files are gone from Storage.
create function public.finish_photo_cleanup(p_paths text[]) returns void
language sql security definer set search_path = '' as $$
  delete from public.photo_uploads u
  where u.path = any(p_paths) and u.state = 'retired' and not exists (
    select 1 from storage.objects o
    where o.bucket_id = private.photo_bucket(u.path) and o.name = u.path);
$$;

grant execute on function public.claim_expired_photos(), public.finish_photo_cleanup(text[]) to service_role;
