-- What the test database provides in place of Supabase.
--
-- Database tests run the migrations on PGlite, which is plain PostgreSQL, so
-- tests/support/database.mjs applies this file first. It holds the minimum of
-- Supabase the migrations depend on, and nothing else: a migration that uses
-- another Supabase object fails the database tests, unless the use sits inside
-- a PL/pgSQL function that no test calls (PostgreSQL looks those names up only
-- when the function runs). The same list is what
-- another provider would have to supply (docs/architecture.md, "Moving off
-- Supabase"). Hosted and local Supabase databases never run this file. It is
-- idempotent.
--
-- Contract:
--   roles   anon, authenticated, service_role (PostgREST conventions)
--           supabase_auth_admin, which owns auth.users and deletes accounts
--   auth    auth.users(id, email, email_confirmed_at, raw_user_meta_data)
--           auth.uid() from the PostgREST JWT claim settings
--   storage storage.buckets, storage.objects (metadata only, RLS enabled)

do $$
declare
  role_name text;
begin
  foreach role_name in array array['anon', 'authenticated', 'service_role', 'supabase_auth_admin'] loop
    if not exists (select 1 from pg_catalog.pg_roles where rolname = role_name) then
      execute format('create role %I nologin', role_name);
    end if;
  end loop;
  -- As on Supabase, where the secret key is not held by the access rules.
  alter role service_role bypassrls;
end
$$;

create schema if not exists auth;

create table if not exists auth.users (
  id uuid primary key,
  email text,
  email_confirmed_at timestamptz,
  raw_user_meta_data jsonb not null default '{}'::jsonb
);
alter table auth.users owner to supabase_auth_admin;

-- Same resolution order as Supabase: the legacy single-claim setting, then the
-- claims object PostgREST sets for each request.
create or replace function auth.uid() returns uuid
language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
  )::uuid
$$;

grant usage on schema auth to anon, authenticated, service_role, supabase_auth_admin;
grant execute on function auth.uid() to anon, authenticated, service_role;

create schema if not exists storage;

create table if not exists storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[],
  created_at timestamptz not null default now()
);

create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null references storage.buckets(id),
  name text not null,
  owner uuid,
  metadata jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bucket_id, name)
);

alter table storage.objects enable row level security;

grant usage on schema storage to anon, authenticated, service_role;
grant select, insert, update, delete on storage.objects to anon, authenticated, service_role;
grant select on storage.buckets to anon, authenticated, service_role;
