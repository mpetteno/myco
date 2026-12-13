-- Catalogue: the shared reference data every garden plans with.
--
-- Signed-in users read everything. Catalogue administrators write: simple
-- entries directly (the column grants below say which columns), entries that
-- span several rows through the functions at the end of this file.
--
-- The catalogue starts empty. Its content comes from an import
-- (catalogue_transfer) or from administrators, never from migrations.
--
-- Every entry carries a version that the database increments on each change;
-- clients send the version they loaded and a stale save is refused.
begin;

create table public.catalogue_administrators (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.catalogue_administrators enable row level security;
grant select on public.catalogue_administrators to authenticated;
create policy catalogue_administrators_read_self on public.catalogue_administrators
  for select to authenticated using (user_id = (select auth.uid()));

create function private.is_catalogue_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.catalogue_administrators where user_id = (select auth.uid()))
$$;
grant execute on function private.is_catalogue_admin() to authenticated;

create function private.require_catalogue_admin() returns void
language plpgsql set search_path = '' as $$
begin
  if not private.is_catalogue_admin() then
    raise exception 'Only catalogue administrators can change the catalogue' using errcode = '42501';
  end if;
end;
$$;

-- Plants ---------------------------------------------------------------------

create table public.plant_families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 100),
  notes text not null default '' check (length(notes) <= 2000),
  plant_spacing_cm numeric check (plant_spacing_cm > 0 and plant_spacing_cm <= 9007199254740991),
  row_spacing_cm numeric check (row_spacing_cm > 0 and row_spacing_cm <= 9007199254740991),
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index plant_families_name_idx on public.plant_families(lower(btrim(name)));

-- A plant type is a crop: tomato, garlic. The app calls it "crop".
create table public.plant_types (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.plant_families(id),
  name text not null check (length(btrim(name)) between 1 and 100),
  scientific_name text not null default '' check (length(scientific_name) <= 200),
  notes text not null default '' check (length(notes) <= 2000),
  plant_spacing_cm numeric check (plant_spacing_cm > 0 and plant_spacing_cm <= 9007199254740991),
  row_spacing_cm numeric check (row_spacing_cm > 0 and row_spacing_cm <= 9007199254740991),
  border_distance_cm numeric not null default 15 check (
    border_distance_cm between 5 and 9007199254740991 and mod(border_distance_cm, 5) = 0),
  living_mulch_enabled boolean not null default false,
  moon_preference text not null default 'any' check (moon_preference in ('any', 'waxing', 'waning')),
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index plant_types_family_name_idx on public.plant_types(family_id, lower(btrim(name)));

-- A null spacing, border distance, living-mulch flag or moon preference
-- inherits the plant type's value.
create table public.plant_cultivars (
  id uuid primary key default gen_random_uuid(),
  plant_type_id uuid not null references public.plant_types(id),
  name text not null check (length(btrim(name)) between 1 and 100),
  notes text not null default '' check (length(notes) <= 2000),
  plant_spacing_cm numeric check (plant_spacing_cm > 0 and plant_spacing_cm <= 9007199254740991),
  row_spacing_cm numeric check (row_spacing_cm > 0 and row_spacing_cm <= 9007199254740991),
  border_distance_cm numeric check (
    border_distance_cm between 5 and 9007199254740991 and mod(border_distance_cm, 5) = 0),
  living_mulch_enabled boolean,
  moon_preference text check (moon_preference in ('any', 'waxing', 'waning')),
  photo_path text unique references public.photo_uploads(path),
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Target of the (cultivar_id, plant_type_id) foreign keys that keep a
  -- cultivar reference consistent with its plant type.
  unique (id, plant_type_id)
);
create unique index plant_cultivars_name_idx on public.plant_cultivars(plant_type_id, lower(btrim(name)));

-- Products and soil preparation -------------------------------------------------

create table public.product_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 100),
  rate_amount numeric,
  rate_unit text,
  -- Marks the category bed preparation uses for this kind of amendment. Set by
  -- the catalogue import, not editable in the app.
  preparation_kind text unique check (preparation_kind in ('fertilizer', 'manure', 'compost', 'soil_amendment')),
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_categories_rate check ((rate_amount is null and rate_unit is null) or (
    rate_amount > 0 and rate_amount <= 9007199254740991 and rate_unit in ('g', 'kg', 'mL', 'L')))
);
create unique index product_categories_name_idx on public.product_categories(lower(btrim(name)));

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.product_categories(id),
  name text not null check (length(btrim(name)) between 1 and 100),
  notes text not null default '' check (length(notes) <= 2000),
  rate_amount numeric,
  rate_unit text,
  archived boolean not null default false,
  photo_path text unique references public.photo_uploads(path),
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_rate check ((rate_amount is null and rate_unit is null) or (
    rate_amount > 0 and rate_amount <= 9007199254740991 and rate_unit in ('g', 'kg', 'mL', 'L')))
);
create unique index products_name_idx on public.products(lower(btrim(name)));

-- Amount of a product, or of any product in a category, per square metre when
-- preparing a bed for a crop. A cultivar row overrides its plant type's.
create table public.preparation_rates (
  id uuid primary key default gen_random_uuid(),
  plant_type_id uuid not null references public.plant_types(id) on delete cascade,
  cultivar_id uuid,
  category_id uuid references public.product_categories(id),
  product_id uuid references public.products(id),
  rate_amount numeric not null check (rate_amount > 0 and rate_amount <= 9007199254740991),
  rate_unit text not null check (rate_unit in ('g', 'kg', 'mL', 'L')),
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(category_id, product_id) = 1),
  unique nulls not distinct (plant_type_id, cultivar_id, category_id, product_id),
  foreign key (cultivar_id, plant_type_id) references public.plant_cultivars(id, plant_type_id) on delete cascade
);

-- Mulch ------------------------------------------------------------------------

create table public.mulch_categories (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code in ('organic', 'synthetic', 'living')),
  name text not null check (length(btrim(name)) between 1 and 100),
  notes text not null default '' check (length(notes) <= 2000),
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.mulch_types (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.mulch_categories(id),
  name text not null check (length(btrim(name)) between 1 and 100),
  notes text not null default '' check (length(notes) <= 2000),
  -- Only living mulch names a plant; see private.check_living_material.
  plant_type_id uuid references public.plant_types(id),
  cultivar_id uuid,
  -- How quantities are estimated: by volume from a depth, or by covered surface.
  estimate_mode text,
  default_depth_cm numeric,
  -- The material a built-in workflow uses: cutting a green manure leaves
  -- 'green_manure_cuttings' on the bed.
  role text unique check (role in ('green_manure_cuttings')),
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mulch_cultivar_requires_crop check (cultivar_id is null or plant_type_id is not null),
  constraint mulch_estimate_mode check (estimate_mode is null or (
    plant_type_id is null and estimate_mode in ('bulk', 'sheet'))),
  constraint mulch_default_depth check (default_depth_cm is null or (
    estimate_mode is not distinct from 'bulk' and default_depth_cm > 0 and default_depth_cm <= 9007199254740991)),
  foreign key (cultivar_id, plant_type_id) references public.plant_cultivars(id, plant_type_id)
);
create unique index mulch_types_name_idx on public.mulch_types(lower(btrim(name)));

-- Crop guidance ------------------------------------------------------------------
-- Guidance, depths and calendar entries belong to a plant type, or to one of
-- its cultivars when cultivar_id is set; a cultivar row overrides the type's.

create table public.plant_guidance (
  id uuid primary key default gen_random_uuid(),
  plant_type_id uuid not null references public.plant_types(id),
  cultivar_id uuid,
  sun_requirement text check (sun_requirement in ('full_sun', 'sun_or_part_shade')),
  tolerates_shade boolean,
  rotation_years integer check (rotation_years > 0 and rotation_years <= 100),
  organic_feed_level text check (organic_feed_level in ('low', 'medium', 'abundant')),
  feed_in_planting_hole boolean,
  monthly_feed boolean,
  reduce_water_before_harvest boolean,
  stop_water_before_harvest boolean,
  watering_notes text check (length(watering_notes) <= 2000),
  irrigation_l_m2_per_watering numeric check (
    irrigation_l_m2_per_watering > 0 and irrigation_l_m2_per_watering <= 9007199254740991),
  seedbed_transplant_min_days integer,
  seedbed_transplant_max_days integer,
  seedbed_survival_percent integer check (seedbed_survival_percent between 1 and 100),
  preparation_category_id uuid references public.product_categories(id),
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint plant_guidance_seedbed_transplant_days_range check (
    (seedbed_transplant_min_days is null and seedbed_transplant_max_days is null) or (
      seedbed_transplant_min_days >= 1 and seedbed_transplant_max_days >= seedbed_transplant_min_days)),
  unique nulls not distinct (plant_type_id, cultivar_id),
  foreign key (cultivar_id, plant_type_id) references public.plant_cultivars(id, plant_type_id)
);

create table public.plant_depths (
  id uuid primary key default gen_random_uuid(),
  plant_type_id uuid not null references public.plant_types(id),
  cultivar_id uuid,
  planting_method text not null default 'seed' check (
    planting_method in ('seed', 'crown', 'bulb', 'tuber', 'sucker', 'offset', 'plant')),
  depth_cm numeric not null check (depth_cm > 0 and depth_cm <= 1000),
  notes text not null default '' check (length(notes) <= 2000),
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (plant_type_id, cultivar_id, planting_method),
  foreign key (cultivar_id, plant_type_id) references public.plant_cultivars(id, plant_type_id)
);

-- A rule relates two targets, each a family, a plant type or a cultivar. The
-- generated keys keep one row per unordered pair.
create table public.companion_rules (
  id uuid primary key default gen_random_uuid(),
  family_a_id uuid references public.plant_families(id),
  plant_type_a_id uuid references public.plant_types(id),
  cultivar_a_id uuid references public.plant_cultivars(id) on delete cascade,
  family_b_id uuid references public.plant_families(id),
  plant_type_b_id uuid references public.plant_types(id),
  cultivar_b_id uuid references public.plant_cultivars(id) on delete cascade,
  relationship text not null check (relationship in ('companion', 'caution')),
  notes text not null default '' check (length(notes) <= 2000),
  first_key text generated always as (coalesce(
    'family:' || family_a_id::text, 'plant:' || plant_type_a_id::text, 'cultivar:' || cultivar_a_id::text)) stored,
  second_key text generated always as (coalesce(
    'family:' || family_b_id::text, 'plant:' || plant_type_b_id::text, 'cultivar:' || cultivar_b_id::text)) stored,
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(family_a_id, plant_type_a_id, cultivar_a_id) = 1),
  check (num_nonnulls(family_b_id, plant_type_b_id, cultivar_b_id) = 1),
  check (first_key <= second_key),
  unique (first_key, second_key)
);

-- What may follow what on the same ground: "current" after "previous".
create table public.rotation_rules (
  id uuid primary key default gen_random_uuid(),
  current_family_id uuid references public.plant_families(id),
  current_plant_type_id uuid references public.plant_types(id),
  current_cultivar_id uuid references public.plant_cultivars(id) on delete cascade,
  previous_family_id uuid references public.plant_families(id),
  previous_plant_type_id uuid references public.plant_types(id),
  previous_cultivar_id uuid references public.plant_cultivars(id) on delete cascade,
  relationship text not null check (relationship in ('favourable_after', 'avoid_after')),
  notes text not null default '' check (length(notes) <= 2000),
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(current_family_id, current_plant_type_id, current_cultivar_id) = 1),
  check (num_nonnulls(previous_family_id, previous_plant_type_id, previous_cultivar_id) = 1),
  unique nulls not distinct (current_family_id, current_plant_type_id, current_cultivar_id,
    previous_family_id, previous_plant_type_id, previous_cultivar_id)
);

-- Planting calendar ------------------------------------------------------------
-- A profile is a climate calendar. Coverage says which regions use it; a
-- garden's region picks the profile. An entry is one activity for one crop,
-- with the month windows in which it can be done.

create table public.calendar_profiles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z][a-z0-9_-]{0,63}$'),
  name text not null check (length(btrim(name)) between 1 and 100),
  notes text not null default '' check (length(notes) <= 2000),
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.calendar_coverage (
  id uuid primary key default gen_random_uuid(),
  calendar_profile_id uuid not null references public.calendar_profiles(id),
  country_code text not null check (country_code = 'IT'),
  region_code text not null unique check (region_code in (
    'IT-21', 'IT-23', 'IT-25', 'IT-32', 'IT-34', 'IT-36', 'IT-42', 'IT-45', 'IT-52', 'IT-55', 'IT-57', 'IT-62')),
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.plant_calendar_entries (
  id uuid primary key default gen_random_uuid(),
  calendar_profile_id uuid not null references public.calendar_profiles(id),
  plant_type_id uuid not null references public.plant_types(id),
  cultivar_id uuid,
  activity text not null check (activity in ('seedbed_sowing', 'direct_sowing', 'transplant', 'harvest')),
  planting_method text not null default 'seed' check (
    planting_method in ('seed', 'crown', 'bulb', 'tuber', 'sucker', 'offset', 'plant')),
  notes text not null default '' check (length(notes) <= 2000),
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (calendar_profile_id, plant_type_id, cultivar_id, activity, planting_method),
  foreign key (cultivar_id, plant_type_id) references public.plant_cultivars(id, plant_type_id)
);

-- A window that ends before it starts wraps over the new year.
create table public.calendar_windows (
  id uuid primary key default gen_random_uuid(),
  calendar_entry_id uuid not null references public.plant_calendar_entries(id),
  start_month integer not null check (start_month between 1 and 12),
  end_month integer not null check (end_month between 1 and 12),
  version bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (calendar_entry_id, start_month, end_month)
);

-- Seed mixtures ------------------------------------------------------------------

create table public.seed_mixtures (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 100),
  notes text not null default '' check (length(notes) <= 2000),
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index seed_mixtures_name_idx on public.seed_mixtures(lower(btrim(name)));

create table public.seed_mixture_components (
  id uuid primary key default gen_random_uuid(),
  mixture_id uuid not null references public.seed_mixtures(id) on delete cascade,
  plant_type_id uuid not null references public.plant_types(id),
  cultivar_id uuid,
  weight_percent numeric not null check (weight_percent > 0 and weight_percent <= 100),
  position integer not null check (position between 0 and 49),
  unique nulls not distinct (mixture_id, plant_type_id, cultivar_id),
  unique (mixture_id, position),
  foreign key (cultivar_id, plant_type_id) references public.plant_cultivars(id, plant_type_id)
);

-- Translations -------------------------------------------------------------------
-- Entry text is stored in English on the entry. This table holds its other
-- wording per language, with the source text it was translated from so the app
-- can tell when a translation is out of date.

-- The translatable fields of each kind of entry; null for other tables.
create function private.translated_fields(p_entity text) returns text[]
language sql immutable set search_path = '' as $$
  select case
    when p_entity in ('plant_families', 'plant_types', 'plant_cultivars', 'seed_mixtures', 'mulch_types',
      'mulch_categories', 'calendar_profiles', 'products') then array['name', 'notes']
    when p_entity = 'product_categories' then array['name']
    when p_entity = 'plant_guidance' then array['watering_notes']
    when p_entity in ('plant_depths', 'plant_calendar_entries', 'companion_rules', 'rotation_rules') then array['notes']
  end
$$;

create function private.valid_catalogue_translation(p_entity text, p_fields jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  allowed constant text[] := private.translated_fields(p_entity);
  pair record;
begin
  if allowed is null or p_fields is null or jsonb_typeof(p_fields) <> 'object' then return false; end if;
  for pair in select * from jsonb_each(p_fields) loop
    if not pair.key = any(allowed) or jsonb_typeof(pair.value) not in ('string', 'null') then return false; end if;
    if jsonb_typeof(pair.value) = 'string' and (
      (pair.key = 'name' and length(btrim(pair.value #>> '{}')) not between 1 and 100)
      or (pair.key <> 'name' and length(pair.value #>> '{}') > 2000)) then return false; end if;
  end loop;
  return true;
end;
$$;

create table public.catalogue_translations (
  -- The entry's table name.
  entity text not null,
  entry_id uuid not null,
  locale text not null check (locale in ('en', 'it')),
  fields jsonb not null,
  -- The entry's own text and version when this translation was saved.
  source_fields jsonb not null,
  source_version bigint not null check (source_version > 0),
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default clock_timestamp(),
  primary key (entity, entry_id, locale),
  check (private.valid_catalogue_translation(entity, fields)),
  check (private.valid_catalogue_translation(entity, source_fields))
);

-- Every translatable entry with its source text, a label and the references
-- the translation screen groups by.
create view public.catalogue_translation_entries with (security_invoker = true) as
select 'plant_families'::text as entity, b.id as entry_id, b.version as source_version,
  jsonb_build_object('name', b.name, 'notes', b.notes) as source, b.name as label, '{}'::jsonb as context
from public.plant_families b
union all
select 'plant_types', b.id, b.version, jsonb_build_object('name', b.name, 'notes', b.notes), b.name, '{}'
from public.plant_types b
union all
select 'plant_cultivars', b.id, b.version, jsonb_build_object('name', b.name, 'notes', b.notes), b.name, '{}'
from public.plant_cultivars b
union all
select 'seed_mixtures', b.id, b.version, jsonb_build_object('name', b.name, 'notes', b.notes), b.name, '{}'
from public.seed_mixtures b
union all
select 'mulch_types', b.id, b.version, jsonb_build_object('name', b.name, 'notes', b.notes), b.name, '{}'
from public.mulch_types b
union all
select 'mulch_categories', b.id, b.version, jsonb_build_object('name', b.name, 'notes', b.notes), b.name, '{}'
from public.mulch_categories b
union all
select 'calendar_profiles', b.id, b.version, jsonb_build_object('name', b.name, 'notes', b.notes), b.name, '{}'
from public.calendar_profiles b
union all
select 'products', b.id, b.version, jsonb_build_object('name', b.name, 'notes', b.notes), b.name,
  jsonb_build_object('category_id', b.category_id)
from public.products b
union all
select 'product_categories', b.id, b.version, jsonb_build_object('name', b.name), b.name, '{}'
from public.product_categories b
union all
select 'plant_guidance', b.id, b.version, jsonb_build_object('watering_notes', b.watering_notes),
  p.name || coalesce(' · ' || c.name, ''),
  jsonb_build_object('plant_type_id', b.plant_type_id, 'cultivar_id', b.cultivar_id)
from public.plant_guidance b
join public.plant_types p on p.id = b.plant_type_id
left join public.plant_cultivars c on c.id = b.cultivar_id
union all
select 'plant_depths', b.id, b.version, jsonb_build_object('notes', b.notes),
  p.name || coalesce(' · ' || c.name, '') || ' · ' || b.planting_method,
  jsonb_build_object('plant_type_id', b.plant_type_id, 'cultivar_id', b.cultivar_id,
    'planting_method', b.planting_method)
from public.plant_depths b
join public.plant_types p on p.id = b.plant_type_id
left join public.plant_cultivars c on c.id = b.cultivar_id
union all
select 'plant_calendar_entries', b.id, b.version, jsonb_build_object('notes', b.notes),
  p.name || coalesce(' · ' || c.name, '') || ' · ' || b.planting_method || ' · ' || b.activity,
  jsonb_build_object('plant_type_id', b.plant_type_id, 'cultivar_id', b.cultivar_id,
    'planting_method', b.planting_method, 'activity', b.activity)
from public.plant_calendar_entries b
join public.plant_types p on p.id = b.plant_type_id
left join public.plant_cultivars c on c.id = b.cultivar_id
union all
select 'companion_rules', b.id, b.version, jsonb_build_object('notes', b.notes),
  coalesce(fa.name, pa.name, ca.name, '') || ' → ' || coalesce(fb.name, pb.name, cb.name, '')
    || ' · ' || b.relationship, '{}'
from public.companion_rules b
left join public.plant_families fa on fa.id = b.family_a_id
left join public.plant_types pa on pa.id = b.plant_type_a_id
left join public.plant_cultivars ca on ca.id = b.cultivar_a_id
left join public.plant_families fb on fb.id = b.family_b_id
left join public.plant_types pb on pb.id = b.plant_type_b_id
left join public.plant_cultivars cb on cb.id = b.cultivar_b_id
union all
select 'rotation_rules', b.id, b.version, jsonb_build_object('notes', b.notes),
  coalesce(fa.name, pa.name, ca.name, '') || ' → ' || coalesce(fb.name, pb.name, cb.name, '')
    || ' · ' || b.relationship, '{}'
from public.rotation_rules b
left join public.plant_families fa on fa.id = b.current_family_id
left join public.plant_types pa on pa.id = b.current_plant_type_id
left join public.plant_cultivars ca on ca.id = b.current_cultivar_id
left join public.plant_families fb on fb.id = b.previous_family_id
left join public.plant_types pb on pb.id = b.previous_plant_type_id
left join public.plant_cultivars cb on cb.id = b.previous_cultivar_id;
grant select on public.catalogue_translation_entries to authenticated;

-- Triggers -----------------------------------------------------------------------

create function private.version_catalogue_entry() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.id <> old.id then
    raise exception 'Catalogue identity cannot be changed' using errcode = '42501';
  end if;
  new.version := old.version + 1;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

-- Translations have no foreign key to their entry, because the entry's table
-- varies; they are removed with it here.
create function private.delete_catalogue_translations() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.catalogue_translations where entity = tg_table_name and entry_id = old.id;
  return null;
end;
$$;

-- An entry's version also covers the rows that describe it, so the editor of a
-- crop or calendar notices when another administrator changed any part of it.
-- The no-op updates below fire the owner's version trigger.
create function private.touch_calendar_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.calendar_profiles set notes = notes where id = new.calendar_profile_id;
  if tg_op = 'UPDATE' and old.calendar_profile_id <> new.calendar_profile_id then
    update public.calendar_profiles set notes = notes where id = old.calendar_profile_id;
  end if;
  return new;
end;
$$;

create function private.touch_guidance_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.cultivar_id is null then update public.plant_types set notes = notes where id = new.plant_type_id;
  else update public.plant_cultivars set notes = notes where id = new.cultivar_id; end if;
  if tg_op = 'UPDATE' and (old.plant_type_id, old.cultivar_id) is distinct from (new.plant_type_id, new.cultivar_id) then
    if old.cultivar_id is null then update public.plant_types set notes = notes where id = old.plant_type_id;
    else update public.plant_cultivars set notes = notes where id = old.cultivar_id; end if;
  end if;
  return new;
end;
$$;

create function private.touch_relationship_owners() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  after_row jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;
  before_row jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
  plant_type_keys constant text[] := array['plant_type_a_id', 'plant_type_b_id',
    'current_plant_type_id', 'previous_plant_type_id'];
  cultivar_keys constant text[] := array['cultivar_a_id', 'cultivar_b_id',
    'current_cultivar_id', 'previous_cultivar_id'];
begin
  update public.plant_types set notes = notes where id in (
    select value::uuid from jsonb_each_text(after_row) join unnest(plant_type_keys) key using (key)
    union select value::uuid from jsonb_each_text(before_row) join unnest(plant_type_keys) key using (key));
  update public.plant_cultivars set notes = notes where id in (
    select value::uuid from jsonb_each_text(after_row) join unnest(cultivar_keys) key using (key)
    union select value::uuid from jsonb_each_text(before_row) join unnest(cultivar_keys) key using (key));
  return null;
end;
$$;

-- Living mulch is a plant whose catalogue entry allows it; other mulch names no
-- plant. A row that was valid stays editable after eligibility is revoked.
create function private.check_living_material() returns trigger
language plpgsql set search_path = '' as $$
declare
  category text;
  eligible boolean;
begin
  if tg_op = 'INSERT' and new.category_id is null then
    raise exception 'Choose a mulch category' using errcode = '23514';
  end if;
  select code into category from public.mulch_categories where id = new.category_id;
  if category = 'living' then
    if tg_op = 'UPDATE' then
      if new.plant_type_id is not distinct from old.plant_type_id
        and new.cultivar_id is not distinct from old.cultivar_id
        and new.category_id is not distinct from old.category_id then return new; end if;
    end if;
    select coalesce(c.living_mulch_enabled, p.living_mulch_enabled) into eligible
    from public.plant_types p
    left join public.plant_cultivars c on c.id = new.cultivar_id and c.plant_type_id = p.id
    where p.id = new.plant_type_id;
    if eligible is distinct from true then
      raise exception 'Living mulch requires an eligible plant' using errcode = '23514';
    end if;
  elsif new.plant_type_id is not null or new.cultivar_id is not null then
    raise exception 'Only living mulch can reference plants' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Checked at commit, so a mixture and its components can be written in any order.
create function private.check_mixture_total() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  mixtures uuid[];
  mixture uuid;
  total numeric;
  component_count integer;
begin
  if tg_table_name = 'seed_mixtures' then mixtures := array[new.id];
  elsif tg_op = 'DELETE' then mixtures := array[old.mixture_id];
  elsif tg_op = 'UPDATE' then mixtures := array[new.mixture_id, old.mixture_id];
  else mixtures := array[new.mixture_id]; end if;
  foreach mixture in array mixtures loop
    continue when not exists (select 1 from public.seed_mixtures where id = mixture);
    select sum(weight_percent), count(*) into total, component_count
    from public.seed_mixture_components where mixture_id = mixture;
    if component_count not between 1 and 50 or total is null or abs(total - 100) > 0.000001 then
      raise exception 'Mixture percentages by weight must total 100%%' using errcode = '23514';
    end if;
  end loop;
  return null;
end;
$$;

-- A cultivar or product photo must be the administrator's own fresh upload; the
-- photo it replaces is handed to cleanup.
create function private.link_catalogue_photo() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  before_path text;
  after_path text;
begin
  if tg_op <> 'INSERT' then before_path := old.photo_path; end if;
  if tg_op <> 'DELETE' then after_path := new.photo_path; end if;
  if before_path is not distinct from after_path then return null; end if;
  if after_path is not null then perform private.attach_photo(after_path, null); end if;
  if before_path is not null then perform private.retire_photo(before_path); end if;
  return null;
end;
$$;

create trigger calendar_coverage_touch_profile after insert or update on public.calendar_coverage
for each row execute function private.touch_calendar_profile();
create trigger plant_calendar_entries_touch_profile after insert or update on public.plant_calendar_entries
for each row execute function private.touch_calendar_profile();
create trigger plant_calendar_entries_touch_owner after insert or update on public.plant_calendar_entries
for each row execute function private.touch_guidance_owner();
create trigger plant_depths_touch_owner after insert or update on public.plant_depths
for each row execute function private.touch_guidance_owner();
create trigger plant_guidance_touch_owner after insert or update on public.plant_guidance
for each row execute function private.touch_guidance_owner();
create trigger companion_rules_touch_owners after insert or delete or update on public.companion_rules
for each row execute function private.touch_relationship_owners();
create trigger rotation_rules_touch_owners after insert or delete or update on public.rotation_rules
for each row execute function private.touch_relationship_owners();
create trigger mulch_types_living_material before insert or update on public.mulch_types
for each row execute function private.check_living_material();
create constraint trigger seed_mixtures_total after insert or update on public.seed_mixtures
deferrable initially deferred for each row execute function private.check_mixture_total();
create constraint trigger seed_mixture_components_total after insert or delete or update on public.seed_mixture_components
deferrable initially deferred for each row execute function private.check_mixture_total();
create trigger plant_cultivars_photo after insert or delete or update of photo_path on public.plant_cultivars
for each row execute function private.link_catalogue_photo();
create trigger products_photo after insert or delete or update of photo_path on public.products
for each row execute function private.link_catalogue_photo();

-- Access ---------------------------------------------------------------------------
-- The same rules for every catalogue table: everyone reads, administrators
-- write, each change increments the version, translations go with their entry.
do $$
declare
  t text;
begin
  foreach t in array array['plant_families', 'plant_types', 'plant_cultivars', 'product_categories', 'products',
    'preparation_rates', 'mulch_categories', 'mulch_types', 'plant_guidance', 'plant_depths', 'companion_rules',
    'rotation_rules', 'calendar_profiles', 'calendar_coverage', 'plant_calendar_entries', 'calendar_windows',
    'seed_mixtures', 'seed_mixture_components', 'catalogue_translations']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (true)', t || '_read', t);
    execute format('create policy %I on public.%I for insert to authenticated
      with check ((select private.is_catalogue_admin()))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated
      using ((select private.is_catalogue_admin())) with check ((select private.is_catalogue_admin()))',
      t || '_update', t);
    if t not in ('seed_mixture_components', 'catalogue_translations') then
      execute format('create trigger %I before update on public.%I
        for each row execute function private.version_catalogue_entry()', t || '_version', t);
    end if;
    if private.translated_fields(t) is not null then
      execute format('create trigger %I after delete on public.%I
        for each row execute function private.delete_catalogue_translations()', t || '_translations', t);
    end if;
  end loop;
end;
$$;

create policy preparation_rates_delete on public.preparation_rates for delete to authenticated
  using ((select private.is_catalogue_admin()));

-- Columns an administrator's client writes directly. Identity, version and
-- timestamps belong to the database. Calendar entries with their windows, seed
-- mixtures and translations are written only by the functions below.
grant insert (name, notes, plant_spacing_cm, row_spacing_cm),
  update (name, notes, plant_spacing_cm, row_spacing_cm)
  on public.plant_families to authenticated;
grant insert (family_id, name, scientific_name, notes, plant_spacing_cm, row_spacing_cm, border_distance_cm,
    living_mulch_enabled, moon_preference),
  update (family_id, name, scientific_name, notes, plant_spacing_cm, row_spacing_cm, border_distance_cm,
    living_mulch_enabled, moon_preference)
  on public.plant_types to authenticated;
grant insert (plant_type_id, name, notes, plant_spacing_cm, row_spacing_cm, border_distance_cm,
    living_mulch_enabled, moon_preference, photo_path),
  update (plant_type_id, name, notes, plant_spacing_cm, row_spacing_cm, border_distance_cm,
    living_mulch_enabled, moon_preference, photo_path)
  on public.plant_cultivars to authenticated;
grant insert (name, rate_amount, rate_unit), update (name, rate_amount, rate_unit)
  on public.product_categories to authenticated;
grant insert (category_id, name, notes, rate_amount, rate_unit, archived, photo_path),
  update (category_id, name, notes, rate_amount, rate_unit, archived, photo_path)
  on public.products to authenticated;
grant insert (plant_type_id, cultivar_id, category_id, product_id, rate_amount, rate_unit),
  update (category_id, product_id, rate_amount, rate_unit), delete
  on public.preparation_rates to authenticated;
grant insert (code, name, notes), update (code, name, notes) on public.mulch_categories to authenticated;
grant insert (category_id, name, notes, plant_type_id, cultivar_id, estimate_mode, default_depth_cm),
  update (category_id, name, notes, plant_type_id, cultivar_id, estimate_mode, default_depth_cm)
  on public.mulch_types to authenticated;
grant insert (plant_type_id, cultivar_id, sun_requirement, tolerates_shade, rotation_years, organic_feed_level,
    feed_in_planting_hole, monthly_feed, reduce_water_before_harvest, stop_water_before_harvest, watering_notes,
    irrigation_l_m2_per_watering, seedbed_transplant_min_days, seedbed_transplant_max_days,
    seedbed_survival_percent, preparation_category_id),
  update (plant_type_id, cultivar_id, sun_requirement, tolerates_shade, rotation_years, organic_feed_level,
    feed_in_planting_hole, monthly_feed, reduce_water_before_harvest, stop_water_before_harvest, watering_notes,
    irrigation_l_m2_per_watering, seedbed_transplant_min_days, seedbed_transplant_max_days,
    seedbed_survival_percent, preparation_category_id)
  on public.plant_guidance to authenticated;
grant insert (plant_type_id, cultivar_id, planting_method, depth_cm, notes),
  update (plant_type_id, cultivar_id, planting_method, depth_cm, notes)
  on public.plant_depths to authenticated;
grant insert (family_a_id, plant_type_a_id, cultivar_a_id, family_b_id, plant_type_b_id, cultivar_b_id,
    relationship, notes),
  update (family_a_id, plant_type_a_id, cultivar_a_id, family_b_id, plant_type_b_id, cultivar_b_id,
    relationship, notes)
  on public.companion_rules to authenticated;
grant insert (current_family_id, current_plant_type_id, current_cultivar_id, previous_family_id,
    previous_plant_type_id, previous_cultivar_id, relationship, notes),
  update (current_family_id, current_plant_type_id, current_cultivar_id, previous_family_id,
    previous_plant_type_id, previous_cultivar_id, relationship, notes)
  on public.rotation_rules to authenticated;
grant insert (code, name, notes), update (code, name, notes) on public.calendar_profiles to authenticated;
grant insert (calendar_profile_id, country_code, region_code),
  update (calendar_profile_id, country_code, region_code)
  on public.calendar_coverage to authenticated;

-- Catalogue photos ---------------------------------------------------------------------

create function public.stage_catalogue_photo(p_photo_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_catalogue_admin();
  return private.stage_photo('catalogue/' || p_photo_id::text, null);
end;
$$;

create function private.can_upload_catalogue_photo(p_path text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.photo_uploads u
  where u.path = p_path and u.garden_id is null and u.uploader_id = (select auth.uid())
    and u.state = 'staged' and u.collect_after > now() and private.is_catalogue_admin()
  for share of u;
  return found;
end;
$$;
grant execute on function private.can_upload_catalogue_photo(text) to authenticated;

create policy catalogue_photo_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'catalogue-images' and name like 'catalogue/%'
    and private.can_upload_catalogue_photo(name));
create policy catalogue_photo_read on storage.objects for select to authenticated
  using (bucket_id = 'catalogue-images' and name like 'catalogue/%' and (
    exists (select 1 from public.plant_cultivars c where c.photo_path = storage.objects.name)
    or exists (select 1 from public.products p where p.photo_path = storage.objects.name)));

-- Functions for entries that span several rows -----------------------------------------------

-- Common start of a removal: the caller is an administrator and the entry is
-- still at the version they loaded. Leaves the entry locked.
create function private.lock_catalogue_entry(p_table text, p_entry_id uuid, p_expected_version bigint)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  loaded_version bigint;
begin
  perform private.require_catalogue_admin();
  if p_entry_id is null or p_expected_version is null or p_expected_version < 1 then
    raise exception 'Choose a loaded catalogue entry' using errcode = '22023';
  end if;
  execute format('select version from public.%I where id = $1 for update', p_table)
    into loaded_version using p_entry_id;
  if loaded_version is null or loaded_version <> p_expected_version then
    raise exception 'Entry changed or was removed; refresh before removing' using errcode = '40001';
  end if;
end;
$$;

-- Foreign keys refuse a family that crops or relationship rules still use.
create function public.remove_plant_family(p_entry_id uuid, p_expected_version bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_catalogue_entry('plant_families', p_entry_id, p_expected_version);
  delete from public.plant_families where id = p_entry_id;
end;
$$;

-- Removes a crop with its guidance, depths, calendar entries and rules. Refused
-- while cultivars, seed mixtures or living mulch use it.
create function public.remove_plant_type(p_entry_id uuid, p_expected_version bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  affected_calendars uuid[];
begin
  perform private.lock_catalogue_entry('plant_types', p_entry_id, p_expected_version);
  if exists (select 1 from public.plant_cultivars where plant_type_id = p_entry_id)
    or exists (select 1 from public.seed_mixture_components where plant_type_id = p_entry_id)
    or exists (select 1 from public.mulch_types where plant_type_id = p_entry_id) then
    raise exception 'Crop is used by cultivars, seed mixtures or living mulch' using errcode = '23503';
  end if;
  select array_agg(distinct calendar_profile_id) into affected_calendars
  from public.plant_calendar_entries where plant_type_id = p_entry_id;
  delete from public.calendar_windows where calendar_entry_id in (
    select id from public.plant_calendar_entries where plant_type_id = p_entry_id);
  delete from public.plant_calendar_entries where plant_type_id = p_entry_id;
  delete from public.plant_depths where plant_type_id = p_entry_id;
  delete from public.plant_guidance where plant_type_id = p_entry_id;
  delete from public.companion_rules where plant_type_a_id = p_entry_id or plant_type_b_id = p_entry_id;
  delete from public.rotation_rules
  where current_plant_type_id = p_entry_id or previous_plant_type_id = p_entry_id;
  delete from public.plant_types where id = p_entry_id;
  update public.calendar_profiles set notes = notes where id = any(affected_calendars);
end;
$$;

-- Removes a cultivar with its guidance, depths and calendar entries; its rules
-- and preparation rates go by foreign key. Refused while living mulch uses it.
create function public.remove_cultivar(p_entry_id uuid, p_expected_version bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  affected_calendars uuid[];
begin
  perform private.lock_catalogue_entry('plant_cultivars', p_entry_id, p_expected_version);
  if exists (select 1 from public.mulch_types where cultivar_id = p_entry_id) then
    raise exception 'Cultivar is referenced by a living mulch type' using errcode = '23503';
  end if;
  select array_agg(distinct calendar_profile_id) into affected_calendars
  from public.plant_calendar_entries where cultivar_id = p_entry_id;
  delete from public.calendar_windows where calendar_entry_id in (
    select id from public.plant_calendar_entries where cultivar_id = p_entry_id);
  delete from public.plant_calendar_entries where cultivar_id = p_entry_id;
  delete from public.plant_depths where cultivar_id = p_entry_id;
  delete from public.plant_guidance where cultivar_id = p_entry_id;
  delete from public.plant_cultivars where id = p_entry_id;
  update public.calendar_profiles set notes = notes where id = any(affected_calendars);
end;
$$;

-- Foreign keys refuse a category that materials still use. The living
-- category also stays while any plant is enabled as living mulch.
create function public.remove_mulch_category(p_entry_id uuid, p_expected_version bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_catalogue_entry('mulch_categories', p_entry_id, p_expected_version);
  if exists (select 1 from public.mulch_categories where id = p_entry_id and code = 'living') and (
    exists (select 1 from public.plant_types where living_mulch_enabled)
    or exists (select 1 from public.plant_cultivars c join public.plant_types p on p.id = c.plant_type_id
      where coalesce(c.living_mulch_enabled, p.living_mulch_enabled))) then
    raise exception 'Category is used by enabled living-mulch plants' using errcode = '23503';
  end if;
  delete from public.mulch_categories where id = p_entry_id;
end;
$$;

create function public.remove_mulch_type(p_entry_id uuid, p_expected_version bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_catalogue_entry('mulch_types', p_entry_id, p_expected_version);
  delete from public.mulch_types where id = p_entry_id;
end;
$$;

-- Foreign keys refuse a category that products, rates or guidance still use.
create function public.remove_product_category(p_entry_id uuid, p_expected_version bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_catalogue_entry('product_categories', p_entry_id, p_expected_version);
  delete from public.product_categories where id = p_entry_id;
end;
$$;

-- Components go with the mixture. Gardens keep their own copy of a mixture.
create function public.remove_seed_mixture(p_entry_id uuid, p_expected_version bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_catalogue_entry('seed_mixtures', p_entry_id, p_expected_version);
  delete from public.seed_mixtures where id = p_entry_id;
end;
$$;

create function private.calendar_range_text(p_windows jsonb) returns text
language sql immutable set search_path = '' as $$
  select coalesce(string_agg(
    (array['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'])[(item->>'start_month')::integer]
    || case when item->>'start_month' = item->>'end_month' then '' else '-' ||
      (array['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'])[(item->>'end_month')::integer] end,
    '; ' order by (item->>'start_month')::integer, (item->>'end_month')::integer), '')
  from jsonb_array_elements(p_windows) item;
$$;

-- Merges overlapping and adjacent month windows, across the new year too.
create function private.normalize_calendar_windows(p_windows jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  active boolean[] := array_fill(false, array[12]);
  item jsonb;
  first_month integer;
  last_month integer;
  m integer;
  ending integer;
  result jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(p_windows) is distinct from 'array' or jsonb_array_length(p_windows) > 24 then
    raise exception 'Invalid calendar windows' using errcode = '23514';
  end if;
  for item in select jsonb_array_elements(p_windows) loop
    if jsonb_typeof(item->'start_month') is distinct from 'number'
      or jsonb_typeof(item->'end_month') is distinct from 'number'
      or coalesce(item->>'start_month', '') !~ '^([1-9]|1[0-2])$'
      or coalesce(item->>'end_month', '') !~ '^([1-9]|1[0-2])$' then
      raise exception 'Months must be integers between 1 and 12' using errcode = '23514';
    end if;
    first_month := (item->>'start_month')::integer;
    last_month := (item->>'end_month')::integer;
    for m in 1..12 loop
      if (first_month <= last_month and m between first_month and last_month)
        or (first_month > last_month and (m >= first_month or m <= last_month)) then active[m] := true; end if;
    end loop;
  end loop;
  if active = array_fill(true, array[12]) then return '[{"start_month":1,"end_month":12}]'::jsonb; end if;
  for m in 1..12 loop
    if active[m] and not active[case when m = 1 then 12 else m - 1 end] then
      ending := m;
      while active[ending % 12 + 1] loop ending := ending % 12 + 1; end loop;
      result := result || jsonb_build_array(jsonb_build_object('start_month', m, 'end_month', ending));
    end if;
  end loop;
  return result;
end;
$$;

-- Saves a calendar entry and replaces its windows. Notes that only repeat the
-- windows as text ("Mar-May") are dropped.
create function public.save_calendar_entry(
  p_entry_id uuid, p_expected_version bigint, p_details jsonb, p_windows jsonb
) returns public.plant_calendar_entries
language plpgsql security definer set search_path = '' as $$
declare
  saved public.plant_calendar_entries;
  merged_windows jsonb;
  entry_notes text := coalesce(p_details->>'notes', '');
  item jsonb;
begin
  perform private.require_catalogue_admin();
  merged_windows := private.normalize_calendar_windows(p_windows);
  if entry_notes = private.calendar_range_text(p_windows) then entry_notes := ''; end if;
  if p_entry_id is null then
    insert into public.plant_calendar_entries(plant_type_id, cultivar_id, calendar_profile_id, activity,
      planting_method, notes)
    values ((p_details->>'plant_type_id')::uuid, (p_details->>'cultivar_id')::uuid,
      (p_details->>'calendar_profile_id')::uuid, p_details->>'activity', p_details->>'planting_method', entry_notes)
    returning * into saved;
  else
    update public.plant_calendar_entries set plant_type_id = (p_details->>'plant_type_id')::uuid,
      cultivar_id = (p_details->>'cultivar_id')::uuid,
      calendar_profile_id = (p_details->>'calendar_profile_id')::uuid, activity = p_details->>'activity',
      planting_method = p_details->>'planting_method', notes = entry_notes
    where id = p_entry_id and version = p_expected_version returning * into saved;
    if not found then
      raise exception 'Calendar changed; refresh before editing' using errcode = '40001';
    end if;
    delete from public.calendar_windows where calendar_entry_id = p_entry_id;
  end if;
  for item in select jsonb_array_elements(merged_windows) loop
    insert into public.calendar_windows(calendar_entry_id, start_month, end_month)
    values (saved.id, (item->>'start_month')::integer, (item->>'end_month')::integer);
  end loop;
  return saved;
end;
$$;

create function public.save_seed_mixture(
  p_mixture_id uuid, p_expected_version bigint, p_details jsonb, p_components jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  mixture uuid;
  item jsonb;
  place integer := 0;
  loaded_version bigint;
begin
  perform private.require_catalogue_admin();
  if jsonb_typeof(p_details) is distinct from 'object' or jsonb_typeof(p_details->'name') is distinct from 'string'
    or jsonb_typeof(p_details->'notes') is distinct from 'string'
    or jsonb_typeof(p_components) is distinct from 'array' then
    raise exception 'Invalid seed mixture' using errcode = '23514';
  end if;
  if jsonb_array_length(p_components) not between 1 and 50 then
    raise exception 'Use 1 to 50 components' using errcode = '23514';
  end if;
  for item in select jsonb_array_elements(p_components) loop
    if jsonb_typeof(item) is distinct from 'object' or jsonb_typeof(item->'plant_type_id') is distinct from 'string'
      or jsonb_typeof(item->'cultivar_id') not in ('string', 'null')
      or jsonb_typeof(item->'weight_percent') is distinct from 'number'
      or (item->>'weight_percent')::numeric <= 0 or (item->>'weight_percent')::numeric > 100 then
      raise exception 'Invalid mixture component' using errcode = '23514';
    end if;
  end loop;
  if abs((select sum((value->>'weight_percent')::numeric) from jsonb_array_elements(p_components)) - 100) > 0.000001 then
    raise exception 'Mixture percentages must total 100%%' using errcode = '23514';
  end if;
  if p_mixture_id is null then
    if p_expected_version is not null then
      raise exception 'Invalid mixture revision' using errcode = '23514';
    end if;
    insert into public.seed_mixtures(name, notes)
    values (btrim(p_details->>'name'), btrim(p_details->>'notes')) returning id into mixture;
  else
    select version into loaded_version from public.seed_mixtures where id = p_mixture_id for update;
    if not found or p_expected_version is null or loaded_version <> p_expected_version then
      raise exception 'Mixture changed; refresh before editing' using errcode = '40001';
    end if;
    mixture := p_mixture_id;
    update public.seed_mixtures set name = btrim(p_details->>'name'), notes = btrim(p_details->>'notes')
    where id = mixture;
    delete from public.seed_mixture_components where mixture_id = mixture;
  end if;
  for item in select jsonb_array_elements(p_components) loop
    insert into public.seed_mixture_components(mixture_id, plant_type_id, cultivar_id, weight_percent, position)
    values (mixture, (item->>'plant_type_id')::uuid, (item->>'cultivar_id')::uuid,
      (item->>'weight_percent')::numeric, place);
    place := place + 1;
  end loop;
  return mixture;
end;
$$;

-- Saves one or both languages of an entry. Each item is
-- { locale, expected_version, fields }; expected_version 0 means not saved yet.
create function public.save_catalogue_translations(
  p_entity text, p_entry_id uuid, p_expected_source_version bigint, p_translations jsonb
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  item jsonb;
  entry_version bigint;
  entry_text jsonb;
  current_version bigint;
  saved public.catalogue_translations;
  result jsonb := '[]'::jsonb;
begin
  perform private.require_catalogue_admin();
  if private.translated_fields(p_entity) is null or p_entry_id is null
    or p_expected_source_version is null or p_expected_source_version < 1 then
    raise exception 'Choose a supported entry' using errcode = '22023';
  end if;
  if p_translations is null or jsonb_typeof(p_translations) <> 'array'
    or jsonb_array_length(p_translations) not between 1 and 2
    or (select count(distinct value->>'locale') from jsonb_array_elements(p_translations))
      <> jsonb_array_length(p_translations) then
    raise exception 'Choose each language once' using errcode = '22023';
  end if;
  execute format('select version from public.%I where id = $1 for share', p_entity)
    into entry_version using p_entry_id;
  if entry_version is null or entry_version <> p_expected_source_version then
    raise exception 'The source entry changed; refresh before translating' using errcode = '40001';
  end if;
  select source into entry_text from public.catalogue_translation_entries
  where entity = p_entity and entry_id = p_entry_id;

  for item in select value from jsonb_array_elements(p_translations) loop
    if jsonb_typeof(item) <> 'object' or not (item ?& array['locale', 'expected_version', 'fields'])
      or jsonb_typeof(item->'expected_version') <> 'number' or (item->>'expected_version')::bigint < 0
      or item->>'locale' is null or item->>'locale' not in ('en', 'it') then
      raise exception 'Check translation details' using errcode = '22023';
    end if;
    if not private.valid_catalogue_translation(p_entity, item->'fields') then
      raise exception 'Check translated fields and text lengths' using errcode = '23514';
    end if;
    select version into current_version from public.catalogue_translations
    where entity = p_entity and entry_id = p_entry_id and locale = item->>'locale' for update;
    if coalesce(current_version, 0) <> (item->>'expected_version')::bigint then
      raise exception 'The translation changed; refresh before saving' using errcode = '40001';
    end if;
    if current_version is null then
      begin
        insert into public.catalogue_translations(entity, entry_id, locale, fields, source_fields, source_version)
        values (p_entity, p_entry_id, item->>'locale', item->'fields', entry_text, entry_version)
        returning * into saved;
      exception when unique_violation then
        raise exception 'The translation changed; refresh before saving' using errcode = '40001';
      end;
    else
      update public.catalogue_translations set fields = item->'fields',
        source_fields = entry_text, source_version = entry_version,
        version = version + 1, updated_at = clock_timestamp()
      where entity = p_entity and entry_id = p_entry_id and locale = item->>'locale'
      returning * into saved;
    end if;
    result := result || jsonb_build_array(to_jsonb(saved));
  end loop;
  return result;
end;
$$;

-- Whether a guidance, depth, calendar or rule row belongs to the entry being
-- edited, as opposed to one the entry merely inherits from its plant type.
create function private.crop_owns_row(p_table text, p_row jsonb, p_plant_type_id uuid, p_cultivar_id uuid)
returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(case
    when p_table in ('plant_guidance', 'plant_depths', 'plant_calendar_entries') then
      (p_row->>'plant_type_id')::uuid = p_plant_type_id
      and (p_row->>'cultivar_id')::uuid is not distinct from p_cultivar_id
    when p_table = 'rotation_rules' and p_cultivar_id is null then
      p_row->>'current_plant_type_id' = p_plant_type_id::text
    when p_table = 'rotation_rules' then p_row->>'current_cultivar_id' = p_cultivar_id::text
    when p_cultivar_id is null then
      p_plant_type_id::text in (p_row->>'plant_type_a_id', p_row->>'plant_type_b_id')
    else p_cultivar_id::text in (p_row->>'cultivar_a_id', p_row->>'cultivar_b_id')
  end, false)
$$;

-- Saves the crop editor: the details of a plant type (or of one cultivar when
-- p_cultivar_id is set) together with the guidance, depth, rule and calendar
-- rows the administrator changed, all or nothing.
--
-- p_changes items: { table, id, version, details, remove?, windows?,
--   source_id?, source_version? }. id is null for a new row. source_* names the
-- inherited row a cultivar override was based on, and must be unchanged.
-- Optional columns keep their value when the payload leaves them out.
create function public.save_crop(
  p_plant_type_id uuid, p_cultivar_id uuid, p_expected_version bigint, p_expected_plant_type_version bigint,
  p_details jsonb, p_changes jsonb, p_photo_path text default null, p_set_photo boolean default false
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  plant_type public.plant_types;
  cultivar public.plant_cultivars;
  item jsonb;
  payload jsonb;
  loaded jsonb;
  source_row jsonb;
  table_name text;
  required text[];
  optional text[];
  written text[];
  columns_sql text;
  values_sql text;
  entry_id uuid;
  owner_id uuid := coalesce(p_cultivar_id, p_plant_type_id);
  owner_kind text := case when p_cultivar_id is null then 'plant_type' else 'cultivar' end;
  owned boolean;
begin
  perform private.require_catalogue_admin();
  if p_plant_type_id is null or p_expected_version is null or p_expected_plant_type_version is null
    or jsonb_typeof(p_details) is distinct from 'object' or jsonb_typeof(p_changes) is distinct from 'array'
    or jsonb_array_length(p_changes) > 1000 or (p_set_photo and p_cultivar_id is null) then
    raise exception 'Invalid crop draft' using errcode = '22023';
  end if;
  select * into plant_type from public.plant_types where id = p_plant_type_id for update;
  if not found or plant_type.version <> p_expected_plant_type_version then
    raise exception 'Crop changed; refresh before saving' using errcode = '40001';
  end if;
  if p_cultivar_id is not null then
    select * into cultivar from public.plant_cultivars
    where id = p_cultivar_id and plant_type_id = p_plant_type_id for update;
    if not found or cultivar.version <> p_expected_version then
      raise exception 'Cultivar changed; refresh before saving' using errcode = '40001';
    end if;
    table_name := 'plant_cultivars';
    required := array['name', 'notes', 'plant_spacing_cm', 'row_spacing_cm', 'border_distance_cm',
      'living_mulch_enabled'];
  else
    if plant_type.version <> p_expected_version then
      raise exception 'Crop changed; refresh before saving' using errcode = '40001';
    end if;
    table_name := 'plant_types';
    required := array['name', 'notes', 'family_id', 'scientific_name', 'plant_spacing_cm', 'row_spacing_cm',
      'border_distance_cm', 'living_mulch_enabled'];
  end if;
  optional := array['moon_preference'];
  select coalesce(array_agg(key), '{}') into written from jsonb_object_keys(p_details) key;
  if not written <@ (required || optional) or not required <@ written then
    raise exception 'Invalid detail fields' using errcode = '22023';
  end if;
  select string_agg(format('%I', key), ','), string_agg(format('v.%I', key), ',')
  into columns_sql, values_sql from unnest(written) key;
  execute format('update public.%I set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1) v) where id = $2',
    table_name, columns_sql, values_sql, table_name) using p_details, owner_id;

  if exists (select 1 from jsonb_array_elements(p_changes) c where c->>'id' is not null
    group by c->>'table', c->>'id' having count(*) > 1) then
    raise exception 'Duplicate draft entries' using errcode = '22023';
  end if;
  for item in select jsonb_array_elements(p_changes) loop
    table_name := item->>'table';
    payload := item->'details';
    entry_id := (item->>'id')::uuid;
    optional := '{}';
    case table_name
      when 'plant_guidance' then
        required := array['plant_type_id', 'cultivar_id', 'sun_requirement', 'tolerates_shade', 'rotation_years',
          'organic_feed_level', 'feed_in_planting_hole', 'monthly_feed', 'reduce_water_before_harvest',
          'stop_water_before_harvest', 'watering_notes'];
        optional := array['seedbed_transplant_min_days', 'seedbed_transplant_max_days',
          'seedbed_survival_percent', 'preparation_category_id', 'irrigation_l_m2_per_watering'];
      when 'plant_depths' then
        required := array['plant_type_id', 'cultivar_id', 'planting_method', 'depth_cm', 'notes'];
      when 'companion_rules' then
        required := array['family_a_id', 'plant_type_a_id', 'cultivar_a_id', 'family_b_id', 'plant_type_b_id',
          'cultivar_b_id', 'relationship', 'notes'];
      when 'rotation_rules' then
        required := array['current_family_id', 'current_plant_type_id', 'current_cultivar_id',
          'previous_family_id', 'previous_plant_type_id', 'previous_cultivar_id', 'relationship', 'notes'];
      when 'plant_calendar_entries' then
        required := array['plant_type_id', 'cultivar_id', 'calendar_profile_id', 'activity', 'planting_method',
          'notes'];
      else raise exception 'Invalid crop editor table' using errcode = '22023';
    end case;
    if jsonb_typeof(payload) is distinct from 'object' then
      raise exception 'Invalid guidance fields' using errcode = '22023';
    end if;
    select coalesce(array_agg(key), '{}') into written from jsonb_object_keys(payload) key;
    if not written <@ (required || optional) or not required <@ written then
      raise exception 'Invalid guidance fields' using errcode = '22023';
    end if;

    if not private.crop_owns_row(table_name, payload, p_plant_type_id, p_cultivar_id) then
      raise exception 'Guidance belongs to a different entry' using errcode = '23514';
    end if;
    if item->>'source_id' is not null then
      execute format('select to_jsonb(t) from public.%I t where id = $1 for share', table_name)
        into source_row using (item->>'source_id')::uuid;
      if source_row is null or (source_row->>'version')::bigint is distinct from (item->>'source_version')::bigint then
        raise exception 'Inherited guidance changed' using errcode = '40001';
      end if;
    end if;
    if entry_id is not null then
      execute format('select to_jsonb(t) from public.%I t where id = $1 for update', table_name)
        into loaded using entry_id;
      if loaded is null or (loaded->>'version')::bigint is distinct from (item->>'version')::bigint then
        raise exception 'Guidance changed' using errcode = '40001';
      end if;
      if not private.crop_owns_row(table_name, loaded, p_plant_type_id, p_cultivar_id) then
        raise exception 'Cannot edit inherited guidance' using errcode = '23514';
      end if;
    end if;

    if coalesce((item->>'remove')::boolean, false) then
      if entry_id is null then raise exception 'Missing guidance entry' using errcode = '22023'; end if;
      if table_name = 'plant_calendar_entries' then
        delete from public.calendar_windows where calendar_entry_id = entry_id;
        update public.calendar_profiles set notes = notes where id = (loaded->>'calendar_profile_id')::uuid;
      end if;
      execute format('delete from public.%I where id = $1', table_name) using entry_id;
    elsif table_name = 'plant_calendar_entries' then
      perform public.save_calendar_entry(entry_id, (item->>'version')::bigint, payload, item->'windows');
    else
      select string_agg(format('%I', key), ','), string_agg(format('v.%I', key), ',')
      into columns_sql, values_sql from unnest(written) key;
      if entry_id is null then
        execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1) v',
          table_name, columns_sql, values_sql, table_name) using payload;
      else
        execute format('update public.%I set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1) v) where id = $2',
          table_name, columns_sql, values_sql, table_name) using payload, entry_id;
      end if;
    end if;
  end loop;

  if p_set_photo then
    update public.plant_cultivars set photo_path = p_photo_path
    where id = p_cultivar_id and photo_path is distinct from p_photo_path;
  end if;
end;
$$;

grant execute on function
  public.stage_catalogue_photo(uuid),
  public.remove_plant_family(uuid, bigint), public.remove_plant_type(uuid, bigint),
  public.remove_cultivar(uuid, bigint), public.remove_mulch_category(uuid, bigint),
  public.remove_mulch_type(uuid, bigint), public.remove_product_category(uuid, bigint),
  public.remove_seed_mixture(uuid, bigint),
  public.save_calendar_entry(uuid, bigint, jsonb, jsonb),
  public.save_seed_mixture(uuid, bigint, jsonb, jsonb),
  public.save_catalogue_translations(text, uuid, bigint, jsonb),
  public.save_crop(uuid, uuid, bigint, bigint, jsonb, jsonb, text, boolean)
to authenticated;

commit;
