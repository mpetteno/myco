-- Foundation: schemas, closed-by-default privileges and shared helpers.
--
--   public     tables, views and the functions the app calls: the API
--   private    validators, helpers and trigger functions; not exposed by the API
--   myco_meta  migration history and environment settings

create schema if not exists private;
revoke all on schema private from public;
-- Policies and constraints run private functions under the caller's rights.
grant usage on schema private to authenticated, service_role;

-- New objects stay closed until a migration grants them. PostgreSQL grants
-- EXECUTE on every new function to PUBLIC, and Supabase grants everything in
-- public to its API roles; both defaults are removed for the migrating role.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

create schema if not exists myco_meta;
revoke all on schema myco_meta from public;

-- Environment switches, set with `node scripts/db/migrate.mjs setting <key> <value>`.
create table myco_meta.settings (
  key text primary key check (key ~ '^[a-z][a-z0-9_]{0,62}$'),
  value jsonb not null,
  updated_at timestamptz not null default now()
);
revoke all on myco_meta.settings from public;
insert into myco_meta.settings(key, value) values ('catalogue_import_enabled', 'false');

-- Fingerprint of a request's arguments. A retry with the same request id must
-- carry the same fingerprint; anything else is a different request.
create function private.request_hash(p_payload jsonb) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(p_payload::text, 'UTF8')), 'hex')
$$;

-- Whether a request repeats the one a row last took. The row keeps the id,
-- member and fingerprint of that request: all three the same make a retry, to
-- be answered with the first result. The same id from another member, or with
-- other content, is refused (22023). Any other id is a new request; if someone
-- changed the row since, the caller's version check answers 40001.
create function private.replayed(
  p_request_id uuid, p_hash text, p_last_request_id uuid, p_last_request_actor uuid, p_last_request_hash text
) returns boolean
language plpgsql stable set search_path = '' as $$
begin
  if p_request_id is null or p_request_id is distinct from p_last_request_id then return false; end if;
  if p_last_request_actor is distinct from (select auth.uid()) or p_last_request_hash is distinct from p_hash then
    raise exception 'This request was already used' using errcode = '22023';
  end if;
  return true;
end;
$$;
