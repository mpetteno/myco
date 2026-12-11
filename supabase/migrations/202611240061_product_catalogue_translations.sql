begin;

create or replace function public.myco_valid_catalogue_translation(entity text, fields jsonb)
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
    when 'products' then array['name','notes']
    when 'product_categories' then array['name']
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

create table public.products_translations (
  entry_id uuid not null references public.products(id) on delete cascade,
  locale text not null check (locale in ('en','it')),
  fields jsonb not null check (public.myco_valid_catalogue_translation('products', fields)),
  source_fields jsonb not null check (public.myco_valid_catalogue_translation('products', source_fields)),
  source_version bigint not null check (source_version > 0),
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (entry_id, locale)
);
alter table public.products_translations enable row level security;
revoke all on public.products_translations from public, anon, authenticated;
grant select on public.products_translations to authenticated;
create policy products_translations_read on public.products_translations
  for select to authenticated using ((select auth.uid()) is not null);

create table public.product_categories_translations (
  entry_id uuid not null references public.product_categories(id) on delete cascade,
  locale text not null check (locale in ('en','it')),
  fields jsonb not null check (public.myco_valid_catalogue_translation('product_categories', fields)),
  source_fields jsonb not null check (public.myco_valid_catalogue_translation('product_categories', source_fields)),
  source_version bigint not null check (source_version > 0),
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (entry_id, locale)
);
alter table public.product_categories_translations enable row level security;
revoke all on public.product_categories_translations from public, anon, authenticated;
grant select on public.product_categories_translations to authenticated;
create policy product_categories_translations_read on public.product_categories_translations
  for select to authenticated using ((select auth.uid()) is not null);

create or replace view public.catalogue_translation_entries with (security_invoker = true) as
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
select 'rotation_rules'::text as entity, b.id as entry_id, b.version as source_version, jsonb_build_object('notes', b.notes) as source, coalesce((select name from public.plant_families where id=b.current_family_id),(select name from public.plant_types where id=b.current_plant_id),(select name from public.plant_cultivars where id=b.current_cultivar_id), '') || ' → ' || coalesce((select name from public.plant_families where id=b.previous_family_id),(select name from public.plant_types where id=b.previous_plant_id),(select name from public.plant_cultivars where id=b.previous_cultivar_id), '') || ' · ' || b.relationship as label, '{}'::jsonb as context from public.rotation_rules b
union all
select 'products', b.id, b.version, jsonb_build_object('name', b.name, 'notes', b.notes), b.name, jsonb_build_object('category_id', b.category_id)
from public.products b
union all
select 'product_categories', b.id, b.version, jsonb_build_object('name', b.name), b.name, '{}'::jsonb
from public.product_categories b;

create or replace view public.catalogue_translations with (security_invoker = true) as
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
select 'rotation_rules'::text as entity, entry_id, locale, fields, source_fields, source_version, version, updated_at from public.rotation_rules_translations
union all
select 'products', entry_id, locale, fields, source_fields, source_version, version, updated_at from public.products_translations
union all
select 'product_categories', entry_id, locale, fields, source_fields, source_version, version, updated_at from public.product_categories_translations;

create or replace function public.myco_save_catalogue_translation(
  p_entity text, p_entry_id uuid, p_locale text, p_expected_source_version bigint,
  p_expected_version bigint, p_fields jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare loaded_fields jsonb; loaded_source bigint; loaded_version bigint; saved jsonb; translation_table text;
begin
  if not exists (select 1 from public.catalogue_administrators where user_id = (select auth.uid())) then
    raise exception 'Only catalogue administrators can edit translations' using errcode = '42501';
  end if;
  if p_entity is null or not p_entity = any(array['plant_families','plant_types','plant_cultivars','seed_mixtures','mulch_types','mulch_categories','calendar_profiles','plant_guidance','plant_depths','plant_calendar_entries','companion_rules','rotation_rules','products','product_categories'])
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

-- Preserve the existing Italian category names in the shared translation store.
insert into public.product_categories_translations (entry_id, locale, fields, source_fields, source_version)
select id, 'it', jsonb_build_object('name', italian_name), jsonb_build_object('name', name), version
from public.product_categories where nullif(btrim(italian_name), '') is not null
on conflict (entry_id, locale) do nothing;

create function public.myco_remove_product_category(entry_id uuid, expected_version bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare loaded_version bigint;
begin
  if not exists (select 1 from public.catalogue_administrators where user_id = (select auth.uid())) then
    raise exception 'Only catalogue administrators can remove entries' using errcode = '42501';
  end if;
  if entry_id is null or expected_version is null or expected_version < 1 then
    raise exception 'Choose a loaded catalogue entry' using errcode = '22023';
  end if;
  select version into loaded_version from public.product_categories where id = entry_id for update;
  if not found or loaded_version <> expected_version then
    raise exception 'Entry changed or was removed; refresh before removing' using errcode = '40001';
  end if;
  -- Existing foreign keys reject removal while the category is in use.
  delete from public.product_categories where id = entry_id;
end;
$$;
revoke all on function public.myco_remove_product_category(uuid,bigint) from public, anon;
grant execute on function public.myco_remove_product_category(uuid,bigint) to authenticated;

notify pgrst, 'reload schema';
commit;
