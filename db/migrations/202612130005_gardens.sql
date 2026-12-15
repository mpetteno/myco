-- Gardens and who can open them.
--
-- A garden row is the identity, name, region and initial size. Its layout lives
-- in drafts and records. Every other garden table is readable through this
-- table's read policy, so access is decided in one place.
begin;

create table public.gardens (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 100),
  -- Size of the empty garden before anything is recorded.
  width_cm bigint not null check (width_cm between 5 and 9007199254740991 and width_cm % 5 = 0),
  length_cm bigint not null check (length_cm between 5 and 9007199254740991 and length_cm % 5 = 0),
  location jsonb not null,
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index gardens_owner_updated_idx on public.gardens(owner_id, updated_at desc);

create table public.garden_members (
  garden_id uuid not null references public.gardens(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (garden_id, user_id)
);
create index garden_members_user_idx on public.garden_members(user_id);

create function private.version_garden() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.owner_id <> old.owner_id or new.id <> old.id then
    raise exception 'Garden identity cannot be changed' using errcode = '42501';
  end if;
  new.version := old.version + 1;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;
create trigger gardens_version before update on public.gardens
for each row execute function private.version_garden();

-- A garden needs a region the planting calendar covers. A location that was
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
  if new.location ? 'enteredLocation' then
    if jsonb_typeof(new.location->'enteredLocation') is distinct from 'string'
      or length(btrim(new.location->>'enteredLocation')) not between 1 and 500 then
      raise exception 'Invalid original location label' using errcode = '23514';
    end if;
  end if;
  if new.location ? 'latitude' or new.location ? 'longitude' then
    if jsonb_typeof(new.location->'latitude') is distinct from 'number'
      or jsonb_typeof(new.location->'longitude') is distinct from 'number' then
      raise exception 'Provide both coordinates or omit them' using errcode = '23514';
    end if;
    if (new.location->>'latitude')::numeric not between -90 and 90
      or (new.location->>'longitude')::numeric not between -180 and 180 then
      raise exception 'Invalid coordinates' using errcode = '23514';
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
grant update (name, location) on public.gardens to authenticated;
grant select on public.garden_members to authenticated;

create policy garden_members_read_self on public.garden_members for select to authenticated
  using (user_id = (select auth.uid()));

create policy gardens_read on public.gardens for select to authenticated
  using (owner_id = (select auth.uid()) or exists (
    select 1 from public.garden_members m
    where m.garden_id = gardens.id and m.user_id = (select auth.uid())));
create policy gardens_create on public.gardens for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy gardens_update on public.gardens for update to authenticated
  using (owner_id = (select auth.uid()) or exists (
    select 1 from public.garden_members m
    where m.garden_id = gardens.id and m.user_id = (select auth.uid())))
  with check (owner_id = (select auth.uid()) or exists (
    select 1 from public.garden_members m
    where m.garden_id = gardens.id and m.user_id = (select auth.uid())));

-- Entry check of every garden write: the caller must be the owner or a member.
-- The row lock makes writes to one garden run one after another.
create function private.lock_garden(p_garden_id uuid) returns public.gardens
language plpgsql security definer set search_path = '' as $$
declare
  result public.gardens;
begin
  select g.* into result from public.gardens g
  where g.id = p_garden_id and (g.owner_id = (select auth.uid()) or exists (
    select 1 from public.garden_members m
    where m.garden_id = g.id and m.user_id = (select auth.uid())))
  for update;
  if not found then raise exception 'Garden is unavailable' using errcode = '42501'; end if;
  return result;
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

grant execute on function public.delete_garden(uuid, bigint), public.share_garden(uuid, text),
  public.unshare_garden(uuid, uuid), public.list_garden_members(uuid) to authenticated;

commit;
