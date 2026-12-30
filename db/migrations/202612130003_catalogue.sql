-- Catalogue: the shared reference data every garden plans with.
--
-- Signed-in users read everything. Catalogue administrators write: simple
-- entries directly (the column grants below say which columns), entries that
-- span several rows through the functions of the catalogue_editing migration.
--
-- The catalogue starts empty. Its content comes from an import
-- (catalogue_transfer) or from administrators, never from migrations.
--
-- Every entry carries a version that the database increments on each change;
-- clients send the version they loaded and a stale save is refused.

create table public.catalogue_administrators (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.catalogue_administrators enable row level security;
grant select on public.catalogue_administrators to authenticated;
-- For npm run account: a hosted project gives the secret key nothing on a new table by itself.
grant select, insert, delete on public.catalogue_administrators to service_role;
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

-- The formats a crop or a cultivar comes in (F1, standard, grafted): at most 20
-- names, none twice whatever its capitals and outer spaces. They are plain
-- words: an area's plant snapshot keeps the one chosen for it.
create function private.valid_formats(p_formats text[]) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(array_ndims(p_formats), 1) = 1 and cardinality(p_formats) <= 20
    and not exists (select 1 from unnest(p_formats) f where f is null or not private.valid_name(f))
    and (select count(distinct lower(btrim(f))) from unnest(p_formats) f) = cardinality(p_formats)
$$;
-- The table checks call it as the role that writes the row.
grant execute on function private.valid_formats(text[]) to authenticated, service_role;

create table public.plant_families (
  id uuid primary key default gen_random_uuid(),
  name private.name_text not null,
  notes private.notes_text not null default '',
  plant_spacing_cm private.measure_cm,
  row_spacing_cm private.measure_cm,
  -- Whether advice notes a green manure of this family that grew before a crop
  -- of the same family, as for the brassicas.
  green_manure_note boolean not null default false,
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index plant_families_name_idx on public.plant_families(lower(btrim(name)));

-- A crop is a kind of plant: tomato, garlic.
create table public.crops (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.plant_families(id),
  name private.name_text not null,
  scientific_name text not null default '' check (length(scientific_name) <= 200),
  notes private.notes_text not null default '',
  formats text[] not null default '{}' check (private.valid_formats(formats)),
  plant_spacing_cm private.measure_cm,
  row_spacing_cm private.measure_cm,
  border_distance_cm numeric not null default 15 check (
    border_distance_cm between 5 and private.max_safe_integer() and mod(border_distance_cm, 5) = 0),
  living_mulch_enabled boolean not null default false,
  moon_preference text not null default 'any' check (moon_preference in ('any', 'waxing', 'waning')),
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index crops_family_name_idx on public.crops(family_id, lower(btrim(name)));

-- A null spacing, border distance, living-mulch flag or moon preference
-- inherits the crop's value, and so does an empty list of formats.
create table public.plant_cultivars (
  id uuid primary key default gen_random_uuid(),
  crop_id uuid not null references public.crops(id),
  name private.name_text not null,
  notes private.notes_text not null default '',
  formats text[] not null default '{}' check (private.valid_formats(formats)),
  plant_spacing_cm private.measure_cm,
  row_spacing_cm private.measure_cm,
  border_distance_cm numeric check (
    border_distance_cm between 5 and private.max_safe_integer() and mod(border_distance_cm, 5) = 0),
  living_mulch_enabled boolean,
  moon_preference text check (moon_preference in ('any', 'waxing', 'waning')),
  photo_path text unique references public.photo_uploads(path),
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Target of the (cultivar_id, crop_id) foreign keys that keep a
  -- cultivar reference consistent with its crop.
  unique (id, crop_id)
);
create unique index plant_cultivars_name_idx on public.plant_cultivars(crop_id, lower(btrim(name)));

-- Products and soil preparation -------------------------------------------------

create table public.product_categories (
  id uuid primary key default gen_random_uuid(),
  name private.name_text not null,
  rate_amount numeric,
  rate_unit text,
  -- Marks the category bed preparation uses for this kind of amendment. Not
  -- editable in the app: it comes with the catalogue file.
  preparation_kind text unique check (preparation_kind in ('fertilizer', 'manure', 'pelleted_manure', 'compost',
    'soil_amendment')),
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Both or neither: with one side empty a plain "or" check would be unknown, which passes.
  constraint product_categories_rate check (num_nonnulls(rate_amount, rate_unit) in (0, 2) and (rate_amount is null
    or (rate_amount > 0 and rate_amount <= private.max_safe_integer() and rate_unit in ('g', 'kg', 'mL', 'L'))))
);
create unique index product_categories_name_idx on public.product_categories(lower(btrim(name)));

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.product_categories(id),
  name private.name_text not null,
  notes private.notes_text not null default '',
  rate_amount numeric,
  rate_unit text,
  archived boolean not null default false,
  photo_path text unique references public.photo_uploads(path),
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_rate check (num_nonnulls(rate_amount, rate_unit) in (0, 2) and (rate_amount is null
    or (rate_amount > 0 and rate_amount <= private.max_safe_integer() and rate_unit in ('g', 'kg', 'mL', 'L'))))
);
create unique index products_name_idx on public.products(lower(btrim(name)));

-- Amount of a product, or of any product in a category, per square metre when
-- preparing a bed for a crop. A cultivar row overrides its crop's.
create table public.preparation_rates (
  id uuid primary key default gen_random_uuid(),
  crop_id uuid not null references public.crops(id) on delete cascade,
  cultivar_id uuid,
  category_id uuid references public.product_categories(id),
  product_id uuid references public.products(id),
  rate_amount numeric not null check (rate_amount > 0 and rate_amount <= private.max_safe_integer()),
  rate_unit text not null check (rate_unit in ('g', 'kg', 'mL', 'L')),
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(category_id, product_id) = 1),
  unique nulls not distinct (crop_id, cultivar_id, category_id, product_id),
  foreign key (cultivar_id, crop_id) references public.plant_cultivars(id, crop_id) on delete cascade
);

-- Mulch ------------------------------------------------------------------------

create table public.mulch_categories (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code in ('organic', 'synthetic', 'living')),
  name private.name_text not null,
  notes private.notes_text not null default '',
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.mulch_types (
  id uuid primary key default gen_random_uuid(),
  -- Never the living category: living mulch is chosen as a plant; see private.refuse_living_material.
  category_id uuid not null references public.mulch_categories(id),
  name private.name_text not null,
  notes private.notes_text not null default '',
  -- How quantities are estimated: by volume from a depth, or by covered surface.
  estimate_mode text,
  default_depth_cm numeric,
  -- The material a built-in workflow uses: cutting a green manure leaves
  -- 'green_manure_cuttings' on the bed, and bed preparation counts 'compost'
  -- as organic cover.
  role text unique check (role in ('green_manure_cuttings', 'compost')),
  -- What the material looks like on the ground: the drawings have one colour
  -- for each look. 'other' is a material the app has no colour for, which gets
  -- one of its own. A living mulch and a material with a role are drawn by
  -- what they are, whatever their look.
  look text not null default 'other' check (look in (
    'straw', 'hay', 'leaves', 'bark', 'cardboard', 'compost', 'grass', 'fabric', 'other')),
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mulch_estimate_mode check (estimate_mode is null or estimate_mode in ('bulk', 'sheet')),
  constraint mulch_default_depth check (default_depth_cm is null or (
    estimate_mode is not distinct from 'bulk' and default_depth_cm > 0 and default_depth_cm <= private.max_safe_integer()))
);
create unique index mulch_types_name_idx on public.mulch_types(lower(btrim(name)));

-- Crop guidance ------------------------------------------------------------------
-- Guidance, depths and calendar entries belong to a crop, or to one of
-- its cultivars when cultivar_id is set; a cultivar row overrides the type's.

create table public.plant_guidance (
  id uuid primary key default gen_random_uuid(),
  crop_id uuid not null references public.crops(id) on delete cascade,
  cultivar_id uuid,
  sun_requirement text check (sun_requirement in ('full_sun', 'sun_or_part_shade')),
  tolerates_shade boolean,
  rotation_years integer check (rotation_years > 0 and rotation_years <= 100),
  organic_feed_level text check (organic_feed_level in ('low', 'medium', 'abundant')),
  feed_in_planting_hole boolean,
  reduce_water_before_harvest boolean,
  stop_water_before_harvest boolean,
  watering_notes private.notes_text,
  seedbed_transplant_min_days integer,
  seedbed_transplant_max_days integer,
  seedbed_survival_percent integer check (seedbed_survival_percent between 1 and 100),
  preparation_category_id uuid references public.product_categories(id),
  -- What to spread per square metre when preparing the ground for the crop; 0 when
  -- the material does not suit it, null for the amount its feed level asks for.
  base_compost_kg numeric check (base_compost_kg between 0 and 100),
  base_manure_kg numeric check (base_manure_kg between 0 and 100),
  base_pellets_g numeric check (base_pellets_g between 0 and 10000),
  -- The days between one turn and the next when an area is planted a part at a time.
  succession_days integer check (succession_days between 1 and 120),
  -- How many turns such an area starts with.
  succession_turns integer check (succession_turns between 2 and 52),
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint plant_guidance_seedbed_transplant_days_range check (
    num_nonnulls(seedbed_transplant_min_days, seedbed_transplant_max_days) in (0, 2)
    and (seedbed_transplant_min_days is null
      or (seedbed_transplant_min_days >= 1 and seedbed_transplant_max_days >= seedbed_transplant_min_days))),
  unique nulls not distinct (crop_id, cultivar_id),
  foreign key (cultivar_id, crop_id) references public.plant_cultivars(id, crop_id) on delete cascade
);

create table public.plant_depths (
  id uuid primary key default gen_random_uuid(),
  crop_id uuid not null references public.crops(id) on delete cascade,
  cultivar_id uuid,
  planting_method text not null default 'seed' check (
    planting_method in ('seed', 'crown', 'bulb', 'tuber', 'sucker', 'offset', 'plant')),
  depth_cm numeric not null check (depth_cm > 0 and depth_cm <= 1000),
  notes private.notes_text not null default '',
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (crop_id, cultivar_id, planting_method),
  foreign key (cultivar_id, crop_id) references public.plant_cultivars(id, crop_id) on delete cascade
);

-- A rule relates two targets, each a family, a crop or a cultivar. The
-- generated keys keep one row per unordered pair.
create table public.companion_rules (
  id uuid primary key default gen_random_uuid(),
  family_a_id uuid references public.plant_families(id),
  crop_a_id uuid references public.crops(id) on delete cascade,
  cultivar_a_id uuid references public.plant_cultivars(id) on delete cascade,
  family_b_id uuid references public.plant_families(id),
  crop_b_id uuid references public.crops(id) on delete cascade,
  cultivar_b_id uuid references public.plant_cultivars(id) on delete cascade,
  relationship text not null check (relationship in ('companion', 'caution')),
  notes private.notes_text not null default '',
  first_key text generated always as (coalesce(
    'family:' || family_a_id::text, 'crop:' || crop_a_id::text, 'cultivar:' || cultivar_a_id::text)) stored,
  second_key text generated always as (coalesce(
    'family:' || family_b_id::text, 'crop:' || crop_b_id::text, 'cultivar:' || cultivar_b_id::text)) stored,
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(family_a_id, crop_a_id, cultivar_a_id) = 1),
  check (num_nonnulls(family_b_id, crop_b_id, cultivar_b_id) = 1),
  check (first_key <= second_key),
  unique (first_key, second_key)
);

-- What may follow what on the same ground: "current" after "previous".
create table public.rotation_rules (
  id uuid primary key default gen_random_uuid(),
  current_family_id uuid references public.plant_families(id),
  current_crop_id uuid references public.crops(id) on delete cascade,
  current_cultivar_id uuid references public.plant_cultivars(id) on delete cascade,
  previous_family_id uuid references public.plant_families(id),
  previous_crop_id uuid references public.crops(id) on delete cascade,
  previous_cultivar_id uuid references public.plant_cultivars(id) on delete cascade,
  relationship text not null check (relationship in ('favourable_after', 'avoid_after')),
  notes private.notes_text not null default '',
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(current_family_id, current_crop_id, current_cultivar_id) = 1),
  check (num_nonnulls(previous_family_id, previous_crop_id, previous_cultivar_id) = 1),
  unique nulls not distinct (current_family_id, current_crop_id, current_cultivar_id,
    previous_family_id, previous_crop_id, previous_cultivar_id)
);

-- Care after planting: what a crop asks for once it is in the ground. A rule
-- belongs to a family, a crop or a cultivar, and those below inherit it. A rule
-- that names another (replaces_id) takes its place for its owner and those
-- below; with applies false it only says that the other does not apply there.
--
-- The timing is optional, and a rule without any is advice to read. start_days
-- counts from the day the crop was planted, repeat_days brings the rule back,
-- end_days is the last day it is asked for, and the months are the season it
-- belongs to, which wraps over the new year when it ends before it starts.
create table public.care_rules (
  id uuid primary key default gen_random_uuid(),
  family_id uuid references public.plant_families(id) on delete cascade,
  crop_id uuid references public.crops(id) on delete cascade,
  cultivar_id uuid references public.plant_cultivars(id) on delete cascade,
  replaces_id uuid references public.care_rules(id) on delete cascade,
  applies boolean not null default true,
  kind text not null check (kind in ('feeding', 'treatment', 'protection', 'plant_work', 'mulch')),
  name private.name_text not null,
  notes private.notes_text not null default '',
  condition_notes private.notes_text not null default '',
  start_days integer check (start_days between 0 and 730),
  repeat_days integer check (repeat_days between 1 and 365),
  end_days integer check (end_days between 0 and 730),
  start_month integer check (start_month between 1 and 12),
  end_month integer check (end_month between 1 and 12),
  -- The kind of product the rule is done with, for the materials of its work.
  product_category_id uuid references public.product_categories(id),
  -- Where the advice comes from: a web address, shown as a link.
  source_url text not null default ''
    check (length(source_url) <= 500 and (source_url = '' or source_url ~ '^https?://[^[:space:]]+$')),
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A mulch rule says whether to mulch (advised, optional, better without) and with a loose
  -- material or a sheet. Its days are those to wait after a transplant; a direct sowing waits
  -- for these when they are given. A sheet goes down before the planting and counts no days.
  mulch_advice text check (mulch_advice in ('advised', 'optional', 'avoid')),
  mulch_form text check (mulch_form in ('loose', 'sheet')),
  sowing_start_days integer check (sowing_start_days between 0 and 730),
  -- A care done in two steps, such as covering and uncovering: the name of the second step,
  -- and how many days after the first it comes; without days, when the season ends.
  then_name private.name_text,
  then_days integer check (then_days between 1 and 730),
  check (then_days is null or then_name is not null),
  check (then_name is null or (kind <> 'mulch' and repeat_days is null)),
  check (then_name is null or then_days is not null or end_month is not null),
  check (then_name is null or start_days is not null or start_month is not null),
  check ((kind = 'mulch') = (mulch_advice is not null)),
  check (kind = 'mulch' or (mulch_form is null and sowing_start_days is null)),
  -- Mulch is laid once, as layers of an area: it does not repeat and spreads no product.
  check (kind <> 'mulch' or (repeat_days is null and product_category_id is null)),
  check (end_days is null or sowing_start_days is null or end_days >= sowing_start_days),
  check (num_nonnulls(family_id, crop_id, cultivar_id) = 1),
  -- A family has nothing above it to replace, and only a replacement can say "does not apply".
  check (replaces_id is null or family_id is null),
  check (applies or replaces_id is not null),
  check (replaces_id is distinct from id),
  -- Both months or neither: with one side empty a plain "or" check would be unknown, which passes.
  check (num_nonnulls(start_month, end_month) in (0, 2)),
  check (end_days is null or end_days >= coalesce(start_days, 0))
);
-- An owner replaces a rule once.
create unique index care_rules_replacement_idx on public.care_rules(replaces_id, coalesce(crop_id, cultivar_id))
  where replaces_id is not null;
create index care_rules_family_idx on public.care_rules(family_id) where family_id is not null;
create index care_rules_crop_idx on public.care_rules(crop_id) where crop_id is not null;
create index care_rules_cultivar_idx on public.care_rules(cultivar_id) where cultivar_id is not null;
create index care_rules_category_idx on public.care_rules(product_category_id) where product_category_id is not null;

-- Whether a crop, or one of its cultivars, inherits a rule: the rule is one first
-- written (it replaces nothing) of the crop's family, or of the crop for a cultivar.
create function private.inherits_care_rule(p_rule public.care_rules, p_crop_id uuid, p_cultivar_id uuid)
returns boolean
language sql stable set search_path = '' as $$
  select p_rule.replaces_id is null and exists (
    select 1 from public.crops c
    where c.id = coalesce(p_crop_id, (select v.crop_id from public.plant_cultivars v where v.id = p_cultivar_id))
      and (p_rule.family_id = c.family_id or (p_cultivar_id is not null and p_rule.crop_id = c.id)))
$$;

-- A rule keeps its owner and the rule it replaces, and replaces only a rule its
-- owner inherits: a replacement is found by going from an entry up to its family.
create function private.check_care_rule() returns trigger
language plpgsql set search_path = '' as $$
declare
  replaced public.care_rules;
begin
  if tg_op = 'UPDATE' and (new.family_id, new.crop_id, new.cultivar_id, new.replaces_id)
      is distinct from (old.family_id, old.crop_id, old.cultivar_id, old.replaces_id) then
    raise exception 'A care rule keeps its owner and the rule it replaces' using errcode = '23514';
  end if;
  if new.replaces_id is not null then
    select * into replaced from public.care_rules where id = new.replaces_id;
    if not private.inherits_care_rule(replaced, new.crop_id, new.cultivar_id) then
      raise exception 'A care rule replaces only a rule its owner inherits' using errcode = '23514';
    end if;
  end if;
  return null;
end;
$$;
create trigger care_rules_check after insert or update on public.care_rules
for each row execute function private.check_care_rule();

-- A crop that changes family, or a cultivar that changes crop, no longer inherits
-- the rules it replaced: its replacements, and those of the crop's cultivars, go.
-- Administrators write both tables directly, so this runs with raised rights.
create function private.drop_unheld_care_replacements() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.care_rules r
  using public.care_rules replaced
  where replaced.id = r.replaces_id
    and (new.id in (r.crop_id, r.cultivar_id)
      or r.cultivar_id in (select v.id from public.plant_cultivars v where v.crop_id = new.id))
    and not private.inherits_care_rule(replaced, r.crop_id, r.cultivar_id);
  return null;
end;
$$;
create trigger crops_care_replacements after update of family_id on public.crops
for each row when (old.family_id is distinct from new.family_id)
execute function private.drop_unheld_care_replacements();
create trigger plant_cultivars_care_replacements after update of crop_id on public.plant_cultivars
for each row when (old.crop_id is distinct from new.crop_id)
execute function private.drop_unheld_care_replacements();

-- Planting calendar ------------------------------------------------------------
-- A profile is a climate calendar. Coverage says which regions use it; a
-- garden's region picks the profile. An entry is one activity for one crop,
-- with the month windows in which it can be done.

create table public.calendar_profiles (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z][a-z0-9_-]{0,63}$'),
  name private.name_text not null,
  notes private.notes_text not null default '',
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.calendar_coverage (
  id uuid primary key default gen_random_uuid(),
  calendar_profile_id uuid not null references public.calendar_profiles(id),
  country_code text not null check (country_code = 'IT'),
  region_code text not null unique check (region_code in (
    'IT-21', 'IT-23', 'IT-25', 'IT-32', 'IT-34', 'IT-36', 'IT-42', 'IT-45', 'IT-52', 'IT-55', 'IT-57', 'IT-62')),
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.plant_calendar_entries (
  id uuid primary key default gen_random_uuid(),
  calendar_profile_id uuid not null references public.calendar_profiles(id),
  crop_id uuid not null references public.crops(id) on delete cascade,
  cultivar_id uuid,
  activity text not null check (activity in ('seedbed_sowing', 'direct_sowing', 'transplant', 'harvest')),
  planting_method text not null default 'seed' check (
    planting_method in ('seed', 'crown', 'bulb', 'tuber', 'sucker', 'offset', 'plant')),
  notes private.notes_text not null default '',
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (calendar_profile_id, crop_id, cultivar_id, activity, planting_method),
  foreign key (cultivar_id, crop_id) references public.plant_cultivars(id, crop_id) on delete cascade
);

-- A window that ends before it starts wraps over the new year.
create table public.calendar_windows (
  id uuid primary key default gen_random_uuid(),
  calendar_entry_id uuid not null references public.plant_calendar_entries(id) on delete cascade,
  start_month integer not null check (start_month between 1 and 12),
  end_month integer not null check (end_month between 1 and 12),
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (calendar_entry_id, start_month, end_month)
);

-- Seed mixtures ------------------------------------------------------------------

create table public.seed_mixtures (
  id uuid primary key default gen_random_uuid(),
  name private.name_text not null,
  notes private.notes_text not null default '',
  version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index seed_mixtures_name_idx on public.seed_mixtures(lower(btrim(name)));

create table public.seed_mixture_components (
  id uuid primary key default gen_random_uuid(),
  mixture_id uuid not null references public.seed_mixtures(id) on delete cascade,
  crop_id uuid not null references public.crops(id),
  cultivar_id uuid,
  weight_percent numeric not null check (weight_percent > 0 and weight_percent <= 100),
  position integer not null check (position between 0 and 49),
  unique nulls not distinct (mixture_id, crop_id, cultivar_id),
  unique (mixture_id, position),
  foreign key (cultivar_id, crop_id) references public.plant_cultivars(id, crop_id)
);

-- Translations -------------------------------------------------------------------
-- Entry text is stored in English on the entry. This table holds its other
-- wording per language, with the source text it was translated from so the app
-- can tell when a translation is out of date.

-- The translatable fields of each kind of entry; null for other tables.
create function private.translated_fields(p_entity text) returns text[]
language sql immutable set search_path = '' as $$
  select case
    when p_entity in ('plant_families', 'crops', 'plant_cultivars', 'seed_mixtures', 'mulch_types',
      'mulch_categories', 'calendar_profiles', 'products') then array['name', 'notes']
    when p_entity = 'product_categories' then array['name']
    when p_entity = 'plant_guidance' then array['watering_notes']
    when p_entity in ('plant_depths', 'plant_calendar_entries', 'companion_rules', 'rotation_rules') then array['notes']
    when p_entity = 'care_rules' then array['name', 'notes', 'condition_notes', 'then_name']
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
      (pair.key in ('name', 'then_name') and not private.valid_name(pair.value #>> '{}'))
      or (pair.key not in ('name', 'then_name') and not private.valid_notes(pair.value #>> '{}'))) then return false; end if;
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
  updated_at timestamptz not null default now(),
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
select 'crops', b.id, b.version, jsonb_build_object('name', b.name, 'notes', b.notes), b.name, '{}'
from public.crops b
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
  jsonb_build_object('crop_id', b.crop_id, 'cultivar_id', b.cultivar_id)
from public.plant_guidance b
join public.crops p on p.id = b.crop_id
left join public.plant_cultivars c on c.id = b.cultivar_id
union all
select 'plant_depths', b.id, b.version, jsonb_build_object('notes', b.notes),
  p.name || coalesce(' · ' || c.name, '') || ' · ' || b.planting_method,
  jsonb_build_object('crop_id', b.crop_id, 'cultivar_id', b.cultivar_id,
    'planting_method', b.planting_method)
from public.plant_depths b
join public.crops p on p.id = b.crop_id
left join public.plant_cultivars c on c.id = b.cultivar_id
union all
select 'plant_calendar_entries', b.id, b.version, jsonb_build_object('notes', b.notes),
  p.name || coalesce(' · ' || c.name, '') || ' · ' || b.planting_method || ' · ' || b.activity,
  jsonb_build_object('crop_id', b.crop_id, 'cultivar_id', b.cultivar_id,
    'planting_method', b.planting_method, 'activity', b.activity)
from public.plant_calendar_entries b
join public.crops p on p.id = b.crop_id
left join public.plant_cultivars c on c.id = b.cultivar_id
union all
select 'companion_rules', b.id, b.version, jsonb_build_object('notes', b.notes),
  coalesce(fa.name, pa.name, ca.name, '') || ' → ' || coalesce(fb.name, pb.name, cb.name, '')
    || ' · ' || b.relationship, '{}'
from public.companion_rules b
left join public.plant_families fa on fa.id = b.family_a_id
left join public.crops pa on pa.id = b.crop_a_id
left join public.plant_cultivars ca on ca.id = b.cultivar_a_id
left join public.plant_families fb on fb.id = b.family_b_id
left join public.crops pb on pb.id = b.crop_b_id
left join public.plant_cultivars cb on cb.id = b.cultivar_b_id
union all
select 'rotation_rules', b.id, b.version, jsonb_build_object('notes', b.notes),
  coalesce(fa.name, pa.name, ca.name, '') || ' → ' || coalesce(fb.name, pb.name, cb.name, '')
    || ' · ' || b.relationship, '{}'
from public.rotation_rules b
left join public.plant_families fa on fa.id = b.current_family_id
left join public.crops pa on pa.id = b.current_crop_id
left join public.plant_cultivars ca on ca.id = b.current_cultivar_id
left join public.plant_families fb on fb.id = b.previous_family_id
left join public.crops pb on pb.id = b.previous_crop_id
left join public.plant_cultivars cb on cb.id = b.previous_cultivar_id
union all
select 'care_rules', b.id, b.version,
  jsonb_build_object('name', b.name, 'notes', b.notes, 'condition_notes', b.condition_notes,
    'then_name', b.then_name),
  coalesce(f.name, p.name, cp.name || ' · ' || c.name, '') || ' · ' || b.name,
  jsonb_build_object('family_id', b.family_id, 'crop_id', coalesce(b.crop_id, c.crop_id),
    'cultivar_id', b.cultivar_id)
from public.care_rules b
left join public.plant_families f on f.id = b.family_id
left join public.crops p on p.id = b.crop_id
left join public.plant_cultivars c on c.id = b.cultivar_id
left join public.crops cp on cp.id = c.crop_id
-- A rule that only says another does not apply has no text of its own to read.
where b.applies;
grant select on public.catalogue_translation_entries to authenticated;

-- Triggers -----------------------------------------------------------------------

create function private.version_catalogue_entry() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.id <> old.id then
    raise exception 'Catalogue identity cannot be changed' using errcode = '42501';
  end if;
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end;
$$;

-- Translations have no foreign key to their entry, because the entry's table
-- varies; they are removed with it here.
create function private.delete_catalogue_translations() returns trigger
language plpgsql set search_path = '' as $$
begin
  delete from public.catalogue_translations where entity = tg_table_name and entry_id = old.id;
  return null;
end;
$$;

-- An entry's version also covers the rows that describe it, so the editor of a
-- crop or calendar notices when another administrator changed any part of it,
-- removed rows included. The no-op updates below fire the owner's version
-- trigger; an owner deleted in the same statement is simply not found.
create function private.touch_calendar_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  after_row jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;
  before_row jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
begin
  update public.calendar_profiles set notes = notes
  where id in ((after_row->>'calendar_profile_id')::uuid, (before_row->>'calendar_profile_id')::uuid);
  return null;
end;
$$;

-- A row describes its cultivar when it names one, else its crop; a care rule
-- may describe a family instead.
create function private.touch_guidance_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  after_row jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;
  before_row jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
begin
  update public.crops set notes = notes where id in (
    select (r->>'crop_id')::uuid from (values (after_row), (before_row)) v(r) where r->>'cultivar_id' is null);
  update public.plant_cultivars set notes = notes where id in (
    select (r->>'cultivar_id')::uuid from (values (after_row), (before_row)) v(r));
  update public.plant_families set notes = notes where id in (
    select (r->>'family_id')::uuid from (values (after_row), (before_row)) v(r));
  return null;
end;
$$;

create function private.touch_relationship_owners() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  after_row jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;
  before_row jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end;
  crop_keys constant text[] := array['crop_a_id', 'crop_b_id',
    'current_crop_id', 'previous_crop_id'];
  cultivar_keys constant text[] := array['cultivar_a_id', 'cultivar_b_id',
    'current_cultivar_id', 'previous_cultivar_id'];
begin
  update public.crops set notes = notes where id in (
    select value::uuid from jsonb_each_text(after_row) join unnest(crop_keys) key using (key)
    union select value::uuid from jsonb_each_text(before_row) join unnest(crop_keys) key using (key));
  update public.plant_cultivars set notes = notes where id in (
    select value::uuid from jsonb_each_text(after_row) join unnest(cultivar_keys) key using (key)
    union select value::uuid from jsonb_each_text(before_row) join unnest(cultivar_keys) key using (key));
  return null;
end;
$$;

-- Living mulch is chosen as a plant, from the crops and cultivars that allow it,
-- so no stored material is of the living category.
create function private.refuse_living_material() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.mulch_categories where id = new.category_id and code = 'living') then
    raise exception 'Living mulch is chosen as a plant' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- A seed mixture has 1 to 50 components (the app's MAX_MIXTURE_COMPONENTS)
-- whose percentages by weight total 100, to within rounding.
create function private.valid_mixture_size(p_count bigint) returns boolean
language sql immutable set search_path = '' as $$
  select p_count between 1 and 50
$$;

create function private.valid_mixture_total(p_total numeric) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(abs(p_total - 100) <= 0.000001, false)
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
    if not private.valid_mixture_size(component_count) or not private.valid_mixture_total(total) then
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

create trigger calendar_coverage_touch_profile after insert or delete or update on public.calendar_coverage
for each row execute function private.touch_calendar_profile();
create trigger plant_calendar_entries_touch_profile after insert or delete or update on public.plant_calendar_entries
for each row execute function private.touch_calendar_profile();
create trigger plant_calendar_entries_touch_owner after insert or delete or update on public.plant_calendar_entries
for each row execute function private.touch_guidance_owner();
create trigger plant_depths_touch_owner after insert or delete or update on public.plant_depths
for each row execute function private.touch_guidance_owner();
create trigger plant_guidance_touch_owner after insert or delete or update on public.plant_guidance
for each row execute function private.touch_guidance_owner();
create trigger care_rules_touch_owner after insert or delete or update on public.care_rules
for each row execute function private.touch_guidance_owner();
create trigger companion_rules_touch_owners after insert or delete or update on public.companion_rules
for each row execute function private.touch_relationship_owners();
create trigger rotation_rules_touch_owners after insert or delete or update on public.rotation_rules
for each row execute function private.touch_relationship_owners();
create trigger mulch_types_living_material before insert or update of category_id on public.mulch_types
for each row execute function private.refuse_living_material();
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
-- write what their client may write, each change increments the version,
-- translations go with their entry.
do $$
declare
  t text;
begin
  foreach t in array array['plant_families', 'crops', 'plant_cultivars', 'product_categories', 'products',
    'preparation_rates', 'mulch_categories', 'mulch_types', 'plant_guidance', 'plant_depths', 'companion_rules',
    'rotation_rules', 'care_rules', 'calendar_profiles', 'calendar_coverage', 'plant_calendar_entries',
    'calendar_windows', 'seed_mixtures', 'seed_mixture_components', 'catalogue_translations']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (true)', t || '_read', t);
    -- Tables written only by the catalogue_editing functions have no column grant, so no write policy.
    if t not in ('preparation_rates', 'care_rules', 'plant_calendar_entries', 'calendar_windows', 'seed_mixtures',
      'seed_mixture_components', 'catalogue_translations') then
      execute format('create policy %I on public.%I for insert to authenticated
        with check ((select private.is_catalogue_admin()))', t || '_insert', t);
      execute format('create policy %I on public.%I for update to authenticated
        using ((select private.is_catalogue_admin())) with check ((select private.is_catalogue_admin()))',
        t || '_update', t);
    end if;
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

-- A care rule that stops applying has no words of its own to read (see
-- catalogue_translation_entries), so its translations go as they would with it.
create trigger care_rules_unapplied after update of applies on public.care_rules
for each row when (old.applies and not new.applies) execute function private.delete_catalogue_translations();

-- Columns an administrator's client writes directly. Version and timestamps
-- belong to the database, and so does the id once a row exists: a new entry of a
-- form is inserted under the id the app chose, so a second press after a lost
-- answer finds the row it wrote. Calendar entries with their windows, care
-- rules, seed mixtures and translations are written only by the
-- catalogue_editing functions, and preparation rates only by a catalogue import.
grant insert (id, name, notes, plant_spacing_cm, row_spacing_cm, green_manure_note),
  update (name, notes, plant_spacing_cm, row_spacing_cm, green_manure_note)
  on public.plant_families to authenticated;
grant insert (id, family_id, name, scientific_name, notes, plant_spacing_cm, row_spacing_cm, border_distance_cm,
    living_mulch_enabled, moon_preference, formats),
  update (family_id, name, scientific_name, notes, plant_spacing_cm, row_spacing_cm, border_distance_cm,
    living_mulch_enabled, moon_preference, formats)
  on public.crops to authenticated;
grant insert (id, crop_id, name, notes, plant_spacing_cm, row_spacing_cm, border_distance_cm,
    living_mulch_enabled, moon_preference, formats, photo_path),
  update (crop_id, name, notes, plant_spacing_cm, row_spacing_cm, border_distance_cm,
    living_mulch_enabled, moon_preference, formats, photo_path)
  on public.plant_cultivars to authenticated;
grant insert (id, name, rate_amount, rate_unit), update (name, rate_amount, rate_unit)
  on public.product_categories to authenticated;
grant insert (id, category_id, name, notes, rate_amount, rate_unit, archived, photo_path),
  update (category_id, name, notes, rate_amount, rate_unit, archived, photo_path)
  on public.products to authenticated;
grant insert (id, code, name, notes), update (code, name, notes) on public.mulch_categories to authenticated;
grant insert (id, category_id, name, notes, estimate_mode, default_depth_cm, look),
  update (category_id, name, notes, estimate_mode, default_depth_cm, look)
  on public.mulch_types to authenticated;
grant insert (crop_id, cultivar_id, sun_requirement, tolerates_shade, rotation_years, organic_feed_level,
    feed_in_planting_hole, reduce_water_before_harvest, stop_water_before_harvest, watering_notes,
    seedbed_transplant_min_days, seedbed_transplant_max_days, seedbed_survival_percent, preparation_category_id,
    base_compost_kg, base_manure_kg, base_pellets_g, succession_days,
    succession_turns),
  update (crop_id, cultivar_id, sun_requirement, tolerates_shade, rotation_years, organic_feed_level,
    feed_in_planting_hole, reduce_water_before_harvest, stop_water_before_harvest, watering_notes,
    seedbed_transplant_min_days, seedbed_transplant_max_days, seedbed_survival_percent, preparation_category_id,
    base_compost_kg, base_manure_kg, base_pellets_g, succession_days,
    succession_turns)
  on public.plant_guidance to authenticated;
grant insert (crop_id, cultivar_id, planting_method, depth_cm, notes),
  update (crop_id, cultivar_id, planting_method, depth_cm, notes)
  on public.plant_depths to authenticated;
grant insert (family_a_id, crop_a_id, cultivar_a_id, family_b_id, crop_b_id, cultivar_b_id,
    relationship, notes),
  update (family_a_id, crop_a_id, cultivar_a_id, family_b_id, crop_b_id, cultivar_b_id,
    relationship, notes)
  on public.companion_rules to authenticated;
grant insert (current_family_id, current_crop_id, current_cultivar_id, previous_family_id,
    previous_crop_id, previous_cultivar_id, relationship, notes),
  update (current_family_id, current_crop_id, current_cultivar_id, previous_family_id,
    previous_crop_id, previous_cultivar_id, relationship, notes)
  on public.rotation_rules to authenticated;
grant insert (id, code, name, notes), update (code, name, notes) on public.calendar_profiles to authenticated;
grant insert (id, calendar_profile_id, country_code, region_code),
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
