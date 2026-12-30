-- Foundation: schemas, closed-by-default privileges and shared helpers.
--
--   public     tables, views and the functions the app calls: the API
--   private    validators, helpers and trigger functions, and the kept answers
--              of crop saves; not exposed by the API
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

-- ---------------------------------------------------------------------------
-- Limits
-- ---------------------------------------------------------------------------

-- The limits every kind of record shares, each written once; the app declares
-- the same in src/domain/fieldLimits.ts (see docs/database.md, "Limits"). A
-- column's check runs with the rights of whoever writes the row, so the
-- helpers the column types call are granted to the API roles.

-- The largest whole number a browser keeps exactly (Number.MAX_SAFE_INTEGER):
-- the bound of measures, counts and versions the app reads as numbers.
create function private.max_safe_integer() returns bigint
language sql immutable set search_path = '' as $$ select 9007199254740991::bigint $$;

-- The largest value of an `integer` column.
create function private.max_integer() returns integer
language sql immutable set search_path = '' as $$ select 2147483647 $$;

-- The most plants, and so rows, of one bed: far more than a real bed holds, it
-- stops a size typed by mistake. The app has it in src/domain/layout/areaRows.ts.
create function private.max_plants_per_bed() returns integer
language sql immutable set search_path = '' as $$ select 1000000 $$;

-- Names of gardens, beds, areas, crops, cultivars, materials, mixtures and
-- composters: 1 to 100 characters once trimmed.
create function private.valid_name(p_value text) returns boolean
language sql immutable set search_path = '' as $$ select length(btrim(p_value)) between 1 and 100 $$;

-- Titles of activities and records: 1 to 120 characters once trimmed.
create function private.valid_title(p_value text) returns boolean
language sql immutable set search_path = '' as $$ select length(btrim(p_value)) between 1 and 120 $$;

-- Identifiers the app makes for areas, layers, pattern components and checklist
-- items: 1 to 128 characters once trimmed.
create function private.valid_id(p_value text) returns boolean
language sql immutable set search_path = '' as $$ select length(btrim(p_value)) between 1 and 128 $$;

-- Notes on anything: at most 2000 characters.
create function private.valid_notes(p_value text) returns boolean
language sql immutable set search_path = '' as $$ select length(p_value) <= 2000 $$;

create domain private.name_text as text check (private.valid_name(value));
create domain private.title_text as text check (private.valid_title(value));
create domain private.notes_text as text check (private.valid_notes(value));
-- A spacing or distance in centimetres: more than 0, up to the largest safe integer.
create domain private.measure_cm as numeric check (value > 0 and value <= private.max_safe_integer());

grant execute on function private.max_safe_integer(), private.valid_name(text), private.valid_title(text),
  private.valid_notes(text) to authenticated, service_role;
