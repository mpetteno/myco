-- Catalogue export and import between environments.
--
-- Production is the catalogue's source of truth. A catalogue administrator
-- exports it from the app as JSON and imports that file into local or dev,
-- keeping production's ids so gardens reference the same entries everywhere.
-- Import replaces the whole catalogue and is refused unless
-- myco_meta.settings enables it, which production never does outside a
-- deliberate one-time load. A successful import turns it off again.

-- Catalogue tables in dependency order: every foreign key points to an earlier
-- table or to the table itself. Environment data stays out: administrators,
-- photo uploads and all garden tables.
create function private.catalogue_tables() returns text[]
language sql immutable set search_path = '' as $$
  select array[
    'plant_families', 'crops', 'plant_cultivars',
    'product_categories', 'products', 'preparation_rates',
    'mulch_categories', 'mulch_types',
    'plant_guidance', 'plant_depths', 'companion_rules', 'rotation_rules', 'care_rules',
    'calendar_profiles', 'calendar_coverage', 'plant_calendar_entries', 'calendar_windows',
    'seed_mixtures', 'seed_mixture_components',
    'catalogue_translations'
  ]::text[]
$$;

create function public.catalogue_import_enabled() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select value = 'true'::jsonb from myco_meta.settings
    where key = 'catalogue_import_enabled'), false)
$$;

create function public.export_catalogue() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  table_name text;
  ordering text;
  table_rows jsonb;
  tables jsonb := '{}'::jsonb;
  schema_version text;
begin
  if not private.is_catalogue_admin() then
    raise exception 'Only catalogue administrators can export the catalogue' using errcode = '42501';
  end if;
  foreach table_name in array private.catalogue_tables() loop
    -- Primary key order, so two exports of the same catalogue are identical.
    select string_agg(format('t.%I', a.attname), ', ' order by array_position(i.indkey::int2[], a.attnum))
    into ordering
    from pg_catalog.pg_index i
    join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
    where i.indrelid = format('public.%I', table_name)::regclass and i.indisprimary;
    execute format('select coalesce(jsonb_agg(to_jsonb(t) order by %s), ''[]''::jsonb) from public.%I t',
      ordering, table_name) into table_rows;
    tables := tables || jsonb_build_object(table_name, table_rows);
  end loop;
  -- Recorded by scripts/db/migrate.mjs; absent where migrations were applied by hand.
  if to_regclass('myco_meta.schema_migrations') is not null then
    execute 'select max(version) from myco_meta.schema_migrations' into schema_version;
  end if;
  return jsonb_build_object('format', 'myco-catalogue', 'formatVersion', 1, 'exportedAt', now(),
    'schemaVersion', schema_version, 'tables', tables);
end;
$$;

-- Replaces the catalogue with an export. A table the file leaves out is left
-- empty and reported; a column this database does not have is skipped and
-- reported, so an export from a slightly different schema still loads. The
-- database's checks stay on, so a file that breaks one is refused as a whole.
create function public.import_catalogue(p_data jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  catalogue constant text[] := private.catalogue_tables();
  -- Photo files are not transferred, so their references are cleared.
  cleared constant text[] := array['plant_cultivars.photo_path', 'products.photo_path'];
  table_name text;
  table_rows jsonb;
  keys text[];
  target_columns text;
  source_values text;
  unknown text[];
  inserted bigint;
  counts jsonb := '{}'::jsonb;
  ignored jsonb := '{}'::jsonb;
  missing text[] := '{}';
  -- The triggers that bump an owner's version when a row describing it is
  -- written. The version triggers themselves fire only on update, and an
  -- import only inserts.
  touching constant regprocedure[] := array[
    'private.touch_calendar_profile()', 'private.touch_guidance_owner()', 'private.touch_relationship_owners()'
  ]::regprocedure[];
  switched text[];
  statement text;
begin
  if not private.is_catalogue_admin() then
    raise exception 'Only catalogue administrators can import the catalogue' using errcode = '42501';
  end if;
  if not public.catalogue_import_enabled() then
    raise exception 'Catalogue import is disabled in this environment' using errcode = '55000';
  end if;
  if jsonb_typeof(p_data) is distinct from 'object' or p_data->>'format' is distinct from 'myco-catalogue'
    or p_data->'formatVersion' is distinct from '1'::jsonb
    or jsonb_typeof(p_data->'tables') is distinct from 'object' then
    raise exception 'This file is not a Myco catalogue export' using errcode = '22023';
  end if;
  select array_agg(name order by name) into unknown
  from jsonb_object_keys(p_data->'tables') name where name <> all(catalogue);
  if unknown is not null then
    raise exception 'The export contains unknown tables: %', array_to_string(unknown, ', ') using errcode = '22023';
  end if;
  foreach table_name in array catalogue loop
    table_rows := p_data->'tables'->table_name;
    if table_rows is not null and (jsonb_typeof(table_rows) <> 'array'
      or exists (select 1 from jsonb_array_elements(table_rows) r where jsonb_typeof(r) <> 'object')) then
      raise exception 'Table % in the export is not a list of rows', table_name using errcode = '22023';
    end if;
  end loop;

  -- Truncate fires no row triggers, so the photos the old entries used are
  -- handed to cleanup here.
  update public.photo_uploads set state = 'retired', collect_after = now()
  where path like 'catalogue/%' and state = 'attached';
  -- No other table references the catalogue, so a plain truncate is enough and
  -- fails loudly if that ever changes.
  execute 'truncate ' || (select string_agg(format('public.%I', t), ', ') from unnest(catalogue) t);
  -- Copy rows exactly as exported, versions included: only the touch triggers
  -- are off. The triggers that refuse a row, the foreign keys and the checks at
  -- commit stay on.
  select coalesce(array_agg(format('alter table %s %%s trigger %I', t.tgrelid::regclass, t.tgname)), '{}')
  into switched
  from pg_catalog.pg_trigger t
  where not t.tgisinternal and t.tgfoid = any(touching)
    and t.tgrelid = any(array(select format('public.%I', c)::regclass from unnest(catalogue) c));
  foreach statement in array switched loop execute format(statement, 'disable'); end loop;

  foreach table_name in array catalogue loop
    table_rows := p_data->'tables'->table_name;
    if table_rows is null then
      missing := missing || table_name;
      counts := counts || jsonb_build_object(table_name, 0);
      continue;
    end if;
    select coalesce(array_agg(distinct key), '{}') into keys
    from jsonb_array_elements(table_rows) r, jsonb_object_keys(r) key;

    select string_agg(format('%I', a.attname), ', ' order by a.attnum),
      string_agg(case when table_name || '.' || a.attname = any(cleared) then 'null' else format('r.%I', a.attname) end,
        ', ' order by a.attnum)
    into target_columns, source_values
    from pg_catalog.pg_attribute a
    where a.attrelid = format('public.%I', table_name)::regclass and a.attnum > 0 and not a.attisdropped
      and a.attgenerated = '' and a.attname = any(keys);

    select array_agg(key order by key) into unknown from unnest(keys) key
    where not exists (select 1 from pg_catalog.pg_attribute a
      where a.attrelid = format('public.%I', table_name)::regclass and a.attnum > 0 and not a.attisdropped
        and a.attname = key);
    if unknown is not null then ignored := ignored || jsonb_build_object(table_name, to_jsonb(unknown)); end if;

    inserted := 0;
    if target_columns is not null then
      execute format('insert into public.%I (%s) select %s from jsonb_populate_recordset(null::public.%I, $1) r',
        table_name, target_columns, source_values, table_name) using table_rows;
      get diagnostics inserted = row_count;
    end if;
    counts := counts || jsonb_build_object(table_name, inserted);
  end loop;

  foreach statement in array switched loop execute format(statement, 'enable'); end loop;

  -- Translations have no foreign key to their entry, so this is checked here.
  if exists (select 1 from public.catalogue_translations t where not exists (
    select 1 from public.catalogue_translation_entries e
    where e.entity = t.entity and e.entry_id = t.entry_id)) then
    raise exception 'The export contains translations of entries it does not contain' using errcode = '23503';
  end if;
  -- One import per switch-on, so production is not replaced twice by mistake. A
  -- refused import, here or by a check at commit, rolls this back too.
  update myco_meta.settings set value = 'false'::jsonb where key = 'catalogue_import_enabled';
  return jsonb_build_object('tables', counts, 'ignoredColumns', ignored, 'missingTables', to_jsonb(missing));
end;
$$;

grant execute on function public.catalogue_import_enabled(), public.export_catalogue(),
  public.import_catalogue(jsonb) to authenticated;
