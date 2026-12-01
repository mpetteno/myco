begin;

-- Translations never update canonical entries or any garden/history snapshot.
create function public.myco_valid_catalogue_translation(entity text, fields jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare allowed text[]; pair record;
begin
  allowed := case entity
    when 'plant_families' then array['name','notes']
    when 'plant_types' then array['name','notes']
    when 'plant_cultivars' then array['name','notes']
    when 'seed_mixtures' then array['name','notes']
    when 'mulch_types' then array['name','notes']
    when 'mulch_categories' then array['name','notes']
    when 'calendar_profiles' then array['name','notes']
    when 'plant_guidance' then array['watering_notes']
    when 'plant_depths' then array['notes']
    when 'plant_calendar_entries' then array['notes']
    when 'companion_rules' then array['notes']
    when 'rotation_rules' then array['notes']
    else null end;
  if allowed is null or fields is null or jsonb_typeof(fields) <> 'object' then return false; end if;
  for pair in select * from jsonb_each(fields) loop
    if not pair.key = any(allowed) or jsonb_typeof(pair.value) not in ('string','null') then return false; end if;
    if jsonb_typeof(pair.value) = 'string' and
      ((pair.key = 'name' and length(btrim(pair.value #>> '{}')) not between 1 and 100)
       or (pair.key <> 'name' and length(pair.value #>> '{}') > 2000)) then return false; end if;
  end loop;
  return true;
end;
$$;
revoke all on function public.myco_valid_catalogue_translation(text,jsonb) from public, anon;
grant execute on function public.myco_valid_catalogue_translation(text,jsonb) to authenticated;

create table public.plant_families_translations (
  entry_id uuid not null references public.plant_families(id) on delete cascade,
  locale text not null check (locale in ('en','it')),
  fields jsonb not null check (public.myco_valid_catalogue_translation('plant_families', fields)),
  source_fields jsonb not null check (public.myco_valid_catalogue_translation('plant_families', source_fields)),
  source_version bigint not null check (source_version > 0),
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (entry_id, locale)
);
alter table public.plant_families_translations enable row level security;
revoke all on public.plant_families_translations from public, anon, authenticated;
grant select on public.plant_families_translations to authenticated;
create policy plant_families_translations_read on public.plant_families_translations
  for select to authenticated using ((select auth.uid()) is not null);

create table public.plant_types_translations (
  entry_id uuid not null references public.plant_types(id) on delete cascade,
  locale text not null check (locale in ('en','it')),
  fields jsonb not null check (public.myco_valid_catalogue_translation('plant_types', fields)),
  source_fields jsonb not null check (public.myco_valid_catalogue_translation('plant_types', source_fields)),
  source_version bigint not null check (source_version > 0),
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (entry_id, locale)
);
alter table public.plant_types_translations enable row level security;
revoke all on public.plant_types_translations from public, anon, authenticated;
grant select on public.plant_types_translations to authenticated;
create policy plant_types_translations_read on public.plant_types_translations
  for select to authenticated using ((select auth.uid()) is not null);

create table public.plant_cultivars_translations (
  entry_id uuid not null references public.plant_cultivars(id) on delete cascade,
  locale text not null check (locale in ('en','it')),
  fields jsonb not null check (public.myco_valid_catalogue_translation('plant_cultivars', fields)),
  source_fields jsonb not null check (public.myco_valid_catalogue_translation('plant_cultivars', source_fields)),
  source_version bigint not null check (source_version > 0),
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (entry_id, locale)
);
alter table public.plant_cultivars_translations enable row level security;
revoke all on public.plant_cultivars_translations from public, anon, authenticated;
grant select on public.plant_cultivars_translations to authenticated;
create policy plant_cultivars_translations_read on public.plant_cultivars_translations
  for select to authenticated using ((select auth.uid()) is not null);

create table public.seed_mixtures_translations (
  entry_id uuid not null references public.seed_mixtures(id) on delete cascade,
  locale text not null check (locale in ('en','it')),
  fields jsonb not null check (public.myco_valid_catalogue_translation('seed_mixtures', fields)),
  source_fields jsonb not null check (public.myco_valid_catalogue_translation('seed_mixtures', source_fields)),
  source_version bigint not null check (source_version > 0),
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (entry_id, locale)
);
alter table public.seed_mixtures_translations enable row level security;
revoke all on public.seed_mixtures_translations from public, anon, authenticated;
grant select on public.seed_mixtures_translations to authenticated;
create policy seed_mixtures_translations_read on public.seed_mixtures_translations
  for select to authenticated using ((select auth.uid()) is not null);

create table public.mulch_types_translations (
  entry_id uuid not null references public.mulch_types(id) on delete cascade,
  locale text not null check (locale in ('en','it')),
  fields jsonb not null check (public.myco_valid_catalogue_translation('mulch_types', fields)),
  source_fields jsonb not null check (public.myco_valid_catalogue_translation('mulch_types', source_fields)),
  source_version bigint not null check (source_version > 0),
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (entry_id, locale)
);
alter table public.mulch_types_translations enable row level security;
revoke all on public.mulch_types_translations from public, anon, authenticated;
grant select on public.mulch_types_translations to authenticated;
create policy mulch_types_translations_read on public.mulch_types_translations
  for select to authenticated using ((select auth.uid()) is not null);

create table public.mulch_categories_translations (
  entry_id uuid not null references public.mulch_categories(id) on delete cascade,
  locale text not null check (locale in ('en','it')),
  fields jsonb not null check (public.myco_valid_catalogue_translation('mulch_categories', fields)),
  source_fields jsonb not null check (public.myco_valid_catalogue_translation('mulch_categories', source_fields)),
  source_version bigint not null check (source_version > 0),
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (entry_id, locale)
);
alter table public.mulch_categories_translations enable row level security;
revoke all on public.mulch_categories_translations from public, anon, authenticated;
grant select on public.mulch_categories_translations to authenticated;
create policy mulch_categories_translations_read on public.mulch_categories_translations
  for select to authenticated using ((select auth.uid()) is not null);

create table public.calendar_profiles_translations (
  entry_id uuid not null references public.calendar_profiles(id) on delete cascade,
  locale text not null check (locale in ('en','it')),
  fields jsonb not null check (public.myco_valid_catalogue_translation('calendar_profiles', fields)),
  source_fields jsonb not null check (public.myco_valid_catalogue_translation('calendar_profiles', source_fields)),
  source_version bigint not null check (source_version > 0),
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (entry_id, locale)
);
alter table public.calendar_profiles_translations enable row level security;
revoke all on public.calendar_profiles_translations from public, anon, authenticated;
grant select on public.calendar_profiles_translations to authenticated;
create policy calendar_profiles_translations_read on public.calendar_profiles_translations
  for select to authenticated using ((select auth.uid()) is not null);

create table public.plant_guidance_translations (
  entry_id uuid not null references public.plant_guidance(id) on delete cascade,
  locale text not null check (locale in ('en','it')),
  fields jsonb not null check (public.myco_valid_catalogue_translation('plant_guidance', fields)),
  source_fields jsonb not null check (public.myco_valid_catalogue_translation('plant_guidance', source_fields)),
  source_version bigint not null check (source_version > 0),
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (entry_id, locale)
);
alter table public.plant_guidance_translations enable row level security;
revoke all on public.plant_guidance_translations from public, anon, authenticated;
grant select on public.plant_guidance_translations to authenticated;
create policy plant_guidance_translations_read on public.plant_guidance_translations
  for select to authenticated using ((select auth.uid()) is not null);

create table public.plant_depths_translations (
  entry_id uuid not null references public.plant_depths(id) on delete cascade,
  locale text not null check (locale in ('en','it')),
  fields jsonb not null check (public.myco_valid_catalogue_translation('plant_depths', fields)),
  source_fields jsonb not null check (public.myco_valid_catalogue_translation('plant_depths', source_fields)),
  source_version bigint not null check (source_version > 0),
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (entry_id, locale)
);
alter table public.plant_depths_translations enable row level security;
revoke all on public.plant_depths_translations from public, anon, authenticated;
grant select on public.plant_depths_translations to authenticated;
create policy plant_depths_translations_read on public.plant_depths_translations
  for select to authenticated using ((select auth.uid()) is not null);

create table public.plant_calendar_entries_translations (
  entry_id uuid not null references public.plant_calendar_entries(id) on delete cascade,
  locale text not null check (locale in ('en','it')),
  fields jsonb not null check (public.myco_valid_catalogue_translation('plant_calendar_entries', fields)),
  source_fields jsonb not null check (public.myco_valid_catalogue_translation('plant_calendar_entries', source_fields)),
  source_version bigint not null check (source_version > 0),
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (entry_id, locale)
);
alter table public.plant_calendar_entries_translations enable row level security;
revoke all on public.plant_calendar_entries_translations from public, anon, authenticated;
grant select on public.plant_calendar_entries_translations to authenticated;
create policy plant_calendar_entries_translations_read on public.plant_calendar_entries_translations
  for select to authenticated using ((select auth.uid()) is not null);

create table public.companion_rules_translations (
  entry_id uuid not null references public.companion_rules(id) on delete cascade,
  locale text not null check (locale in ('en','it')),
  fields jsonb not null check (public.myco_valid_catalogue_translation('companion_rules', fields)),
  source_fields jsonb not null check (public.myco_valid_catalogue_translation('companion_rules', source_fields)),
  source_version bigint not null check (source_version > 0),
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (entry_id, locale)
);
alter table public.companion_rules_translations enable row level security;
revoke all on public.companion_rules_translations from public, anon, authenticated;
grant select on public.companion_rules_translations to authenticated;
create policy companion_rules_translations_read on public.companion_rules_translations
  for select to authenticated using ((select auth.uid()) is not null);

create table public.rotation_rules_translations (
  entry_id uuid not null references public.rotation_rules(id) on delete cascade,
  locale text not null check (locale in ('en','it')),
  fields jsonb not null check (public.myco_valid_catalogue_translation('rotation_rules', fields)),
  source_fields jsonb not null check (public.myco_valid_catalogue_translation('rotation_rules', source_fields)),
  source_version bigint not null check (source_version > 0),
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (entry_id, locale)
);
alter table public.rotation_rules_translations enable row level security;
revoke all on public.rotation_rules_translations from public, anon, authenticated;
grant select on public.rotation_rules_translations to authenticated;
create policy rotation_rules_translations_read on public.rotation_rules_translations
  for select to authenticated using ((select auth.uid()) is not null);

create view public.catalogue_translation_entries with (security_invoker = true) as
select 'plant_families'::text as entity, b.id as entry_id, b.version as source_version, jsonb_build_object('name', b.name,'notes', b.notes) as source, b.name as label, '{}'::jsonb as context from public.plant_families b
union all
select 'plant_types'::text as entity, b.id as entry_id, b.version as source_version, jsonb_build_object('name', b.name,'notes', b.notes) as source, b.name as label, '{}'::jsonb as context from public.plant_types b
union all
select 'plant_cultivars'::text as entity, b.id as entry_id, b.version as source_version, jsonb_build_object('name', b.name,'notes', b.notes) as source, b.name as label, '{}'::jsonb as context from public.plant_cultivars b
union all
select 'seed_mixtures'::text as entity, b.id as entry_id, b.version as source_version, jsonb_build_object('name', b.name,'notes', b.notes) as source, b.name as label, '{}'::jsonb as context from public.seed_mixtures b
union all
select 'mulch_types'::text as entity, b.id as entry_id, b.version as source_version, jsonb_build_object('name', b.name,'notes', b.notes) as source, b.name as label, '{}'::jsonb as context from public.mulch_types b
union all
select 'mulch_categories'::text as entity, b.id as entry_id, b.version as source_version, jsonb_build_object('name', b.name,'notes', b.notes) as source, b.name as label, '{}'::jsonb as context from public.mulch_categories b
union all
select 'calendar_profiles'::text as entity, b.id as entry_id, b.version as source_version, jsonb_build_object('name', b.name,'notes', b.notes) as source, b.name as label, '{}'::jsonb as context from public.calendar_profiles b
union all
select 'plant_guidance'::text as entity, b.id as entry_id, b.version as source_version, jsonb_build_object('watering_notes', b.watering_notes) as source, coalesce((select p.name from public.plant_types p where p.id=b.plant_type_id), '') || coalesce(' · ' || (select c.name from public.plant_cultivars c where c.id=b.cultivar_id), '') as label, jsonb_build_object('plant_type_id', b.plant_type_id, 'cultivar_id', b.cultivar_id) as context from public.plant_guidance b
union all
select 'plant_depths'::text as entity, b.id as entry_id, b.version as source_version, jsonb_build_object('notes', b.notes) as source, coalesce((select p.name from public.plant_types p where p.id=b.plant_type_id), '') || coalesce(' · ' || (select c.name from public.plant_cultivars c where c.id=b.cultivar_id), '') || ' · ' || b.planting_method as label, jsonb_build_object('plant_type_id', b.plant_type_id, 'cultivar_id', b.cultivar_id, 'planting_method', b.planting_method) as context from public.plant_depths b
union all
select 'plant_calendar_entries'::text as entity, b.id as entry_id, b.version as source_version, jsonb_build_object('notes', b.notes) as source, coalesce((select p.name from public.plant_types p where p.id=b.plant_type_id), '') || coalesce(' · ' || (select c.name from public.plant_cultivars c where c.id=b.cultivar_id), '') || ' · ' || b.planting_method || ' · ' || b.activity as label, jsonb_build_object('plant_type_id', b.plant_type_id, 'cultivar_id', b.cultivar_id, 'planting_method', b.planting_method, 'activity', b.activity) as context from public.plant_calendar_entries b
union all
select 'companion_rules'::text as entity, b.id as entry_id, b.version as source_version, jsonb_build_object('notes', b.notes) as source, coalesce((select name from public.plant_families where id=b.family_a_id),(select name from public.plant_types where id=b.plant_a_id),(select name from public.plant_cultivars where id=b.cultivar_a_id), '') || ' → ' || coalesce((select name from public.plant_families where id=b.family_b_id),(select name from public.plant_types where id=b.plant_b_id),(select name from public.plant_cultivars where id=b.cultivar_b_id), '') || ' · ' || b.relationship as label, '{}'::jsonb as context from public.companion_rules b
union all
select 'rotation_rules'::text as entity, b.id as entry_id, b.version as source_version, jsonb_build_object('notes', b.notes) as source, coalesce((select name from public.plant_families where id=b.current_family_id),(select name from public.plant_types where id=b.current_plant_id),(select name from public.plant_cultivars where id=b.current_cultivar_id), '') || ' → ' || coalesce((select name from public.plant_families where id=b.previous_family_id),(select name from public.plant_types where id=b.previous_plant_id),(select name from public.plant_cultivars where id=b.previous_cultivar_id), '') || ' · ' || b.relationship as label, '{}'::jsonb as context from public.rotation_rules b;

create view public.catalogue_translations with (security_invoker = true) as
select 'plant_families'::text as entity, entry_id, locale, fields, source_fields, source_version, version, updated_at from public.plant_families_translations
union all
select 'plant_types'::text as entity, entry_id, locale, fields, source_fields, source_version, version, updated_at from public.plant_types_translations
union all
select 'plant_cultivars'::text as entity, entry_id, locale, fields, source_fields, source_version, version, updated_at from public.plant_cultivars_translations
union all
select 'seed_mixtures'::text as entity, entry_id, locale, fields, source_fields, source_version, version, updated_at from public.seed_mixtures_translations
union all
select 'mulch_types'::text as entity, entry_id, locale, fields, source_fields, source_version, version, updated_at from public.mulch_types_translations
union all
select 'mulch_categories'::text as entity, entry_id, locale, fields, source_fields, source_version, version, updated_at from public.mulch_categories_translations
union all
select 'calendar_profiles'::text as entity, entry_id, locale, fields, source_fields, source_version, version, updated_at from public.calendar_profiles_translations
union all
select 'plant_guidance'::text as entity, entry_id, locale, fields, source_fields, source_version, version, updated_at from public.plant_guidance_translations
union all
select 'plant_depths'::text as entity, entry_id, locale, fields, source_fields, source_version, version, updated_at from public.plant_depths_translations
union all
select 'plant_calendar_entries'::text as entity, entry_id, locale, fields, source_fields, source_version, version, updated_at from public.plant_calendar_entries_translations
union all
select 'companion_rules'::text as entity, entry_id, locale, fields, source_fields, source_version, version, updated_at from public.companion_rules_translations
union all
select 'rotation_rules'::text as entity, entry_id, locale, fields, source_fields, source_version, version, updated_at from public.rotation_rules_translations;
revoke all on public.catalogue_translation_entries, public.catalogue_translations from public, anon, authenticated;
grant select on public.catalogue_translation_entries, public.catalogue_translations to authenticated;

-- One language is saved atomically. Independent translation revisions protect editors,
-- and a locked canonical revision prevents translating an entry that changed meanwhile.
create function public.myco_save_catalogue_translation(
  p_entity text, p_entry_id uuid, p_locale text, p_expected_source_version bigint,
  p_expected_version bigint, p_fields jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare loaded_fields jsonb; loaded_source bigint; loaded_version bigint; saved jsonb; translation_table text;
begin
  if not exists (select 1 from public.catalogue_administrators where user_id = (select auth.uid())) then
    raise exception 'Only catalogue administrators can edit translations' using errcode = '42501';
  end if;
  if p_entity is null or not p_entity = any(array['plant_families','plant_types','plant_cultivars','seed_mixtures','mulch_types','mulch_categories','calendar_profiles','plant_guidance','plant_depths','plant_calendar_entries','companion_rules','rotation_rules'])
    or p_entry_id is null or p_locale is null or p_locale not in ('en','it')
    or p_expected_source_version is null or p_expected_source_version < 1
    or p_expected_version is null or p_expected_version < 0 then
    raise exception 'Choose a supported entry and language' using errcode = '22023';
  end if;
  if not public.myco_valid_catalogue_translation(p_entity, p_fields) then
    raise exception 'Check translated fields and text lengths' using errcode = '23514';
  end if;
  execute format('select version from public.%I where id = $1 for share', p_entity)
    into loaded_source using p_entry_id;
  if loaded_source is null or loaded_source <> p_expected_source_version then
    raise exception 'The source entry changed; refresh before translating' using errcode = '40001';
  end if;
  select source into loaded_fields from public.catalogue_translation_entries where entity = p_entity and entry_id = p_entry_id;
  translation_table := p_entity || '_translations';
  execute format('select version from public.%I where entry_id = $1 and locale = $2 for update', translation_table)
    into loaded_version using p_entry_id, p_locale;
  if coalesce(loaded_version, 0) <> p_expected_version then
    raise exception 'The translation changed; refresh before saving' using errcode = '40001';
  end if;
  if loaded_version is null then
    begin
      execute format('insert into public.%I(entry_id,locale,source_version,fields,source_fields) values($1,$2,$3,$4,$5) returning to_jsonb(%I.*)', translation_table, translation_table)
        into saved using p_entry_id, p_locale, loaded_source, p_fields, loaded_fields;
    exception when unique_violation then
      raise exception 'The translation changed; refresh before saving' using errcode = '40001';
    end;
  else
    execute format('update public.%I set fields=$3, source_version=$4, source_fields=$5, version=version+1, updated_at=clock_timestamp() where entry_id=$1 and locale=$2 returning to_jsonb(%I.*)', translation_table, translation_table)
      into saved using p_entry_id, p_locale, p_fields, loaded_source, loaded_fields;
  end if;
  return saved || jsonb_build_object('entity', p_entity);
end;
$$;
revoke all on function public.myco_save_catalogue_translation(text,uuid,text,bigint,bigint,jsonb) from public, anon;
grant execute on function public.myco_save_catalogue_translation(text,uuid,text,bigint,bigint,jsonb) to authenticated;

-- Save all edited languages for one entry in a single transaction.
create function public.myco_save_catalogue_translations(
  p_entity text, p_entry_id uuid, p_expected_source_version bigint, p_translations jsonb
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare item jsonb; result jsonb := '[]'::jsonb;
begin
  if p_translations is null or jsonb_typeof(p_translations) <> 'array' then
    raise exception 'Choose translations to save' using errcode = '22023';
  end if;
  if jsonb_array_length(p_translations) not between 1 and 2
    or (select count(distinct value->>'locale') from jsonb_array_elements(p_translations)) <> jsonb_array_length(p_translations) then
    raise exception 'Choose each language once' using errcode = '22023';
  end if;
  for item in select value from jsonb_array_elements(p_translations) loop
    if jsonb_typeof(item) <> 'object' or not (item ?& array['locale','expected_version','fields'])
      or jsonb_typeof(item->'expected_version') <> 'number' then
      raise exception 'Check translation details' using errcode = '22023';
    end if;
    result := result || jsonb_build_array(public.myco_save_catalogue_translation(
      p_entity, p_entry_id, item->>'locale', p_expected_source_version,
      (item->>'expected_version')::bigint, item->'fields'));
  end loop;
  return result;
end;
$$;
revoke all on function public.myco_save_catalogue_translations(text,uuid,bigint,jsonb) from public, anon;
grant execute on function public.myco_save_catalogue_translations(text,uuid,bigint,jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
