-- Gardens and who can open them.
--
-- A garden row is the identity, name, region and initial size. Its layout lives
-- in drafts and records. Every garden table, this one included, is readable
-- through `private.my_garden_ids()`, so access is decided in one place.

create table public.gardens (
  id uuid primary key default gen_random_uuid(),
  -- The person creating the garden; the row policy refuses anyone else.
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 100),
  -- Size of the empty garden before anything is recorded.
  width_cm bigint not null check (width_cm between 5 and 9007199254740991 and width_cm % 5 = 0),
  length_cm bigint not null check (length_cm between 5 and 9007199254740991 and length_cm % 5 = 0),
  location jsonb not null,
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index gardens_owner_idx on public.gardens(owner_id);

create table public.garden_members (
  garden_id uuid not null references public.gardens(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (garden_id, user_id)
);
create index garden_members_user_idx on public.garden_members(user_id);

-- The gardens the caller owns or is a member of: the one access list that every
-- read rule and every garden write checks. A policy reads it as
-- `garden_id = any (array(select private.my_garden_ids()))`, which the primary
-- key serves; "owner or member" written in the policy itself scans every garden.
create function private.my_garden_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select g.id from public.gardens g where g.owner_id = (select auth.uid())
  union all
  select m.garden_id from public.garden_members m where m.user_id = (select auth.uid())
$$;
grant execute on function private.my_garden_ids() to authenticated;

create function private.version_garden() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.owner_id <> old.owner_id or new.id <> old.id then
    raise exception 'Garden identity cannot be changed' using errcode = '42501';
  end if;
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end;
$$;
create trigger gardens_version before update on public.gardens
for each row execute function private.version_garden();

-- A garden needs a region the planting calendar covers, and keeps only that
-- region and an optional city. A location that was
-- valid when saved stays usable if coverage changes afterwards.
create function private.check_garden_location() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.location is null then
    raise exception 'A supported garden region is required' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' then
    if new.location = old.location then return new; end if;
  end if;
  if jsonb_typeof(new.location) is distinct from 'object'
    or exists (
      select 1 from jsonb_object_keys(new.location) as key
      where key not in ('displayName', 'countryCode', 'regionCode', 'city')
    )
    or jsonb_typeof(new.location->'displayName') is distinct from 'string'
    or length(btrim(new.location->>'displayName')) not between 1 and 1000
    or new.location->>'countryCode' is distinct from 'IT'
    or not exists (
      select 1 from public.calendar_coverage
      where country_code = new.location->>'countryCode' and region_code = new.location->>'regionCode'
    ) then
    raise exception 'Choose a supported garden region' using errcode = '23514';
  end if;
  if new.location ? 'city' then
    if jsonb_typeof(new.location->'city') is distinct from 'string' or length(new.location->>'city') > 100 then
      raise exception 'City must be text of at most 100 characters' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
create trigger gardens_location before insert or update of location on public.gardens
for each row execute function private.check_garden_location();

alter table public.gardens enable row level security;
alter table public.garden_members enable row level security;

grant select on public.gardens to authenticated;
grant insert (id, owner_id, name, width_cm, length_cm, location) on public.gardens to authenticated;
grant select on public.garden_members to authenticated;

create policy garden_members_read_self on public.garden_members for select to authenticated
  using (user_id = (select auth.uid()));

-- The owner test on the row itself lets a new garden be returned by the insert
-- that creates it: the list is read when the statement starts.
create policy gardens_read on public.gardens for select to authenticated
  using (owner_id = (select auth.uid()) or id = any (array(select private.my_garden_ids())));
create policy gardens_create on public.gardens for insert to authenticated
  with check (owner_id = (select auth.uid()));

-- Entry check of every garden function: the caller must be the owner or a
-- member. A function that only reads, such as a review, stops here.
create function private.garden_for(p_garden_id uuid) returns public.gardens
language plpgsql stable set search_path = '' as $$
declare
  result public.gardens;
begin
  select g.* into result from public.gardens g
  where g.id = p_garden_id and g.id = any (array(select private.my_garden_ids()));
  if not found then raise exception 'Garden is unavailable' using errcode = '42501'; end if;
  return result;
end;
$$;

-- Entry check of every garden write: `garden_for`, then the garden row locked,
-- so writes to one garden run one after another. `for no key update` does not
-- block the foreign-key checks of rows other tables add for the garden.
create function private.lock_garden(p_garden_id uuid) returns public.gardens
language plpgsql set search_path = '' as $$
declare
  result public.gardens;
begin
  select g.* into result from public.gardens g
  where g.id = (private.garden_for(p_garden_id)).id
  for no key update;
  if not found then raise exception 'Garden is unavailable' using errcode = '42501'; end if;
  return result;
end;
$$;

-- The caller's own garden at the version they loaded, locked for a change only
-- its owner may make.
create function private.lock_own_garden(p_garden_id uuid, p_expected_version bigint) returns public.gardens
language plpgsql set search_path = '' as $$
declare
  garden public.gardens;
begin
  if p_garden_id is null or p_expected_version is null then
    raise exception 'A garden and its expected version are required' using errcode = '22023';
  end if;
  select g.* into garden from public.gardens g where g.id = p_garden_id for no key update;
  if not found then raise exception 'Garden not found' using errcode = 'P0002'; end if;
  if garden.owner_id is distinct from (select auth.uid()) then
    raise exception 'Only the garden owner can change its name or region' using errcode = '42501';
  end if;
  if garden.version <> p_expected_version then
    raise exception 'Garden version changed' using errcode = '40001';
  end if;
  return garden;
end;
$$;

-- Renaming a garden and changing its region are the owner's: the region sets
-- the planting calendar for everyone in the garden. The table checks the name
-- and the location trigger the region.
create function public.save_garden_name(p_garden_id uuid, p_expected_version bigint, p_name text)
returns public.gardens
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens := private.lock_own_garden(p_garden_id, p_expected_version);
begin
  update public.gardens set name = btrim(p_name) where id = garden.id returning * into garden;
  return garden;
end;
$$;

create function public.save_garden_location(p_garden_id uuid, p_expected_version bigint, p_location jsonb)
returns public.gardens
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens := private.lock_own_garden(p_garden_id, p_expected_version);
begin
  update public.gardens set location = p_location where id = garden.id returning * into garden;
  return garden;
end;
$$;

create function public.delete_garden(p_garden_id uuid, p_expected_version bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  garden_owner uuid;
  garden_version bigint;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_garden_id is null or p_expected_version is null or p_expected_version < 1 then
    raise exception 'A garden and expected revision are required' using errcode = '22023';
  end if;
  select owner_id, version into garden_owner, garden_version
  from public.gardens where id = p_garden_id for update;
  -- Safe retry if a successful response was lost or the owner already deleted it.
  if not found then return; end if;
  if garden_owner <> (select auth.uid()) then
    raise exception 'Only the garden owner can delete this garden' using errcode = '42501';
  end if;
  if garden_version <> p_expected_version then
    raise exception 'Garden revision changed' using errcode = '40001';
  end if;
  delete from public.gardens where id = p_garden_id;
end;
$$;

create function public.share_garden(p_garden_id uuid, p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  recipient uuid;
begin
  perform 1 from public.gardens
  where id = p_garden_id and owner_id = (select auth.uid()) for update;
  if not found then
    raise exception 'Only the garden owner can manage sharing' using errcode = '42501';
  end if;
  if p_email is null or length(btrim(p_email)) = 0 then
    raise exception 'Enter an email address' using errcode = '22023';
  end if;
  select id into recipient from auth.users
  where lower(email) = lower(btrim(p_email)) and email_confirmed_at is not null;
  if recipient is null then
    raise exception 'No confirmed account with this email address' using errcode = 'P0002';
  end if;
  if recipient = (select auth.uid()) then
    raise exception 'The owner already has access' using errcode = '22023';
  end if;
  insert into public.garden_members(garden_id, user_id) values (p_garden_id, recipient)
  on conflict (garden_id, user_id) do nothing;
end;
$$;

create function public.unshare_garden(p_garden_id uuid, p_user_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.gardens
  where id = p_garden_id and owner_id = (select auth.uid()) for update;
  if not found then
    raise exception 'Only the garden owner can manage sharing' using errcode = '42501';
  end if;
  delete from public.garden_members where garden_id = p_garden_id and user_id = p_user_id;
end;
$$;

-- An editor leaves a garden shared with them; the owner deletes it instead.
-- The drafts they made stay in the garden. Safe to retry: the second call finds
-- no membership and the garden lock's access check would refuse it, so the row
-- is locked without that check and a missing membership is a success.
create function public.leave_garden(p_garden_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  garden_owner uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_garden_id is null then raise exception 'Choose a garden to leave' using errcode = '22023'; end if;
  select owner_id into garden_owner from public.gardens where id = p_garden_id for no key update;
  if not found then return; end if;
  if garden_owner = (select auth.uid()) then
    raise exception 'The owner cannot leave the garden; delete it instead' using errcode = '22023';
  end if;
  delete from public.garden_members where garden_id = p_garden_id and user_id = (select auth.uid());
end;
$$;

create function public.list_garden_members(p_garden_id uuid)
returns table (user_id uuid, email text)
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.gardens where id = p_garden_id and owner_id = (select auth.uid())) then
    raise exception 'Only the garden owner can manage sharing' using errcode = '42501';
  end if;
  return query
  select m.user_id, u.email::text from public.garden_members m
  join auth.users u on u.id = m.user_id
  where m.garden_id = p_garden_id order by lower(u.email), m.user_id;
end;
$$;

grant execute on function public.save_garden_name(uuid, bigint, text),
  public.save_garden_location(uuid, bigint, jsonb) to authenticated;
grant execute on function public.delete_garden(uuid, bigint), public.share_garden(uuid, text),
  public.unshare_garden(uuid, uuid), public.leave_garden(uuid), public.list_garden_members(uuid) to authenticated;
