-- Catalogue editing: the functions for entries that span several rows. Each
-- checks that the caller is a catalogue administrator and that the entry is
-- still at the version they loaded. The tables are in the catalogue migration.

-- Common start of a removal: the caller is an administrator and the entry is
-- still at the version they loaded. Leaves the entry locked. An entry already
-- gone needs no check: the removal that follows changes nothing, so removing
-- it again succeeds quietly.
create function private.lock_catalogue_entry(p_table text, p_entry_id uuid, p_expected_version bigint)
returns void
language plpgsql set search_path = '' as $$
declare
  loaded_version bigint;
begin
  perform private.require_catalogue_admin();
  if p_entry_id is null or p_expected_version is null or p_expected_version < 1 then
    raise exception 'Choose a loaded catalogue entry' using errcode = '22023';
  end if;
  execute format('select version from public.%I where id = $1 for update', p_table)
    into loaded_version using p_entry_id;
  if loaded_version <> p_expected_version then
    raise exception 'Entry changed; refresh before removing' using errcode = '40001';
  end if;
end;
$$;

-- Foreign keys refuse a family that crops or relationship rules still use.
create function public.delete_plant_family(p_entry_id uuid, p_expected_version bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_catalogue_entry('plant_families', p_entry_id, p_expected_version);
  delete from public.plant_families where id = p_entry_id;
end;
$$;

-- Removes a crop; its guidance, depths, calendar entries and rules go by
-- foreign key, and the calendar profiles they named change version. Refused
-- while cultivars or seed mixtures use it.
create function public.delete_crop(p_entry_id uuid, p_expected_version bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_catalogue_entry('crops', p_entry_id, p_expected_version);
  if exists (select 1 from public.plant_cultivars where crop_id = p_entry_id)
    or exists (select 1 from public.seed_mixture_components where crop_id = p_entry_id) then
    raise exception 'Crop is used by cultivars or seed mixtures' using errcode = '23503';
  end if;
  delete from public.crops where id = p_entry_id;
end;
$$;

-- Removes a cultivar; its guidance, depths, calendar entries, rules and
-- preparation rates go by foreign key. A seed mixture that uses it refuses
-- the delete (23503).
create function public.delete_cultivar(p_entry_id uuid, p_expected_version bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_catalogue_entry('plant_cultivars', p_entry_id, p_expected_version);
  delete from public.plant_cultivars where id = p_entry_id;
end;
$$;

-- Whether a crop, or one of its cultivars, may be sown as a living mulch: a
-- cultivar's own setting, else its crop's. Ids come as text, as layers name
-- them; an unknown id is not eligible.
create function private.living_mulch_eligible(p_crop_id text, p_cultivar_id text) returns boolean
language sql stable set search_path = '' as $$
  select coalesce((
    select case when p_cultivar_id is null then p.living_mulch_enabled
      else coalesce(c.living_mulch_enabled, p.living_mulch_enabled) end
    from public.crops p
    left join public.plant_cultivars c on c.crop_id = p.id and c.id::text = p_cultivar_id
    where p.id::text = p_crop_id and (p_cultivar_id is null or c.id is not null)), false)
$$;

-- Foreign keys refuse a category that materials still use. The living
-- category also stays while any plant is enabled as living mulch.
create function public.delete_mulch_category(p_entry_id uuid, p_expected_version bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_catalogue_entry('mulch_categories', p_entry_id, p_expected_version);
  if exists (select 1 from public.mulch_categories where id = p_entry_id and code = 'living') and (
    exists (select 1 from public.crops p where private.living_mulch_eligible(p.id::text, null))
    or exists (select 1 from public.plant_cultivars c
      where private.living_mulch_eligible(c.crop_id::text, c.id::text))) then
    raise exception 'Category is used by enabled living-mulch plants' using errcode = '23503';
  end if;
  delete from public.mulch_categories where id = p_entry_id;
end;
$$;

create function public.delete_mulch_type(p_entry_id uuid, p_expected_version bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_catalogue_entry('mulch_types', p_entry_id, p_expected_version);
  delete from public.mulch_types where id = p_entry_id;
end;
$$;

-- Foreign keys refuse a category that products, rates or guidance still use.
create function public.delete_product_category(p_entry_id uuid, p_expected_version bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_catalogue_entry('product_categories', p_entry_id, p_expected_version);
  delete from public.product_categories where id = p_entry_id;
end;
$$;

-- Components go with the mixture. Gardens keep their own copy of a mixture.
create function public.delete_seed_mixture(p_entry_id uuid, p_expected_version bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_catalogue_entry('seed_mixtures', p_entry_id, p_expected_version);
  delete from public.seed_mixtures where id = p_entry_id;
end;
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

-- Saves a calendar entry and replaces its windows. Only save_crop calls it, after
-- checking the caller is a catalogue admin.
create function private.save_calendar_entry(
  p_entry_id uuid, p_expected_version bigint, p_details jsonb, p_windows jsonb
) returns public.plant_calendar_entries
language plpgsql set search_path = '' as $$
declare
  saved public.plant_calendar_entries;
  merged_windows jsonb;
  entry_notes text := coalesce(p_details->>'notes', '');
  item jsonb;
begin
  merged_windows := private.normalize_calendar_windows(p_windows);
  if p_entry_id is null then
    insert into public.plant_calendar_entries(crop_id, cultivar_id, calendar_profile_id, activity,
      planting_method, notes)
    values ((p_details->>'crop_id')::uuid, (p_details->>'cultivar_id')::uuid,
      (p_details->>'calendar_profile_id')::uuid, p_details->>'activity', p_details->>'planting_method', entry_notes)
    returning * into saved;
  else
    update public.plant_calendar_entries set crop_id = (p_details->>'crop_id')::uuid,
      cultivar_id = (p_details->>'cultivar_id')::uuid,
      calendar_profile_id = (p_details->>'calendar_profile_id')::uuid, activity = p_details->>'activity',
      planting_method = p_details->>'planting_method', notes = entry_notes
    where id = p_entry_id and version = p_expected_version returning * into saved;
    if not found then
      if not exists (select 1 from public.plant_calendar_entries where id = p_entry_id) then
        raise exception 'Calendar entry was removed' using errcode = 'P0002';
      end if;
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

-- Saves a mixture and its components in one go. With no expected version it makes a new
-- one, under p_mixture_id when given; otherwise it updates p_mixture_id at that version. A new
-- mixture sent again under its id, after a lost answer, updates the mixture the first call
-- made while that is at its first version, and is refused as changed after.
create function public.save_seed_mixture(
  p_mixture_id uuid, p_expected_version bigint, p_details jsonb, p_components jsonb
) returns public.seed_mixtures
language plpgsql security definer set search_path = '' as $$
declare
  mixture uuid;
  saved public.seed_mixtures;
  item jsonb;
  place integer := 0;
  loaded_version bigint;
  expected bigint := p_expected_version;
begin
  perform private.require_catalogue_admin();
  if jsonb_typeof(p_details) is distinct from 'object' or jsonb_typeof(p_details->'name') is distinct from 'string'
    or jsonb_typeof(p_details->'notes') is distinct from 'string'
    or jsonb_typeof(p_components) is distinct from 'array' then
    raise exception 'Invalid seed mixture' using errcode = '23514';
  end if;
  if not private.valid_mixture_size(jsonb_array_length(p_components)) then
    raise exception 'Use 1 to 50 components' using errcode = '23514';
  end if;
  for item in select jsonb_array_elements(p_components) loop
    if jsonb_typeof(item) is distinct from 'object' or jsonb_typeof(item->'crop_id') is distinct from 'string'
      or jsonb_typeof(item->'cultivar_id') not in ('string', 'null')
      or jsonb_typeof(item->'weight_percent') is distinct from 'number'
      or (item->>'weight_percent')::numeric <= 0 or (item->>'weight_percent')::numeric > 100 then
      raise exception 'Invalid mixture component' using errcode = '23514';
    end if;
  end loop;
  if not private.valid_mixture_total((select sum((value->>'weight_percent')::numeric) from jsonb_array_elements(p_components))) then
    raise exception 'Mixture percentages must total 100%%' using errcode = '23514';
  end if;
  if expected is null and p_mixture_id is not null
    and exists (select 1 from public.seed_mixtures where id = p_mixture_id) then
    -- The new mixture again, after a lost answer: what this call sends replaces what the first made.
    expected := 1;
  end if;
  if expected is null then
    insert into public.seed_mixtures(id, name, notes)
    values (coalesce(p_mixture_id, gen_random_uuid()), btrim(p_details->>'name'), btrim(p_details->>'notes'))
    returning id into mixture;
  elsif p_mixture_id is null then
    raise exception 'Invalid mixture version' using errcode = '23514';
  else
    select version into loaded_version from public.seed_mixtures where id = p_mixture_id for update;
    if not found then raise exception 'Mixture was removed' using errcode = 'P0002'; end if;
    if loaded_version <> expected then
      raise exception 'Mixture changed; refresh before editing' using errcode = '40001';
    end if;
    mixture := p_mixture_id;
    update public.seed_mixtures set name = btrim(p_details->>'name'), notes = btrim(p_details->>'notes')
    where id = mixture;
    delete from public.seed_mixture_components where mixture_id = mixture;
  end if;
  for item in select jsonb_array_elements(p_components) loop
    insert into public.seed_mixture_components(mixture_id, crop_id, cultivar_id, weight_percent, position)
    values (mixture, (item->>'crop_id')::uuid, (item->>'cultivar_id')::uuid,
      (item->>'weight_percent')::numeric, place);
    place := place + 1;
  end loop;
  select * into saved from public.seed_mixtures where id = mixture;
  return saved;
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
  if entry_version is null then
    raise exception 'The source entry was removed' using errcode = 'P0002';
  end if;
  if entry_version <> p_expected_source_version then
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
        version = version + 1, updated_at = now()
      where entity = p_entity and entry_id = p_entry_id and locale = item->>'locale'
      returning * into saved;
    end if;
    result := result || jsonb_build_array(to_jsonb(saved));
  end loop;
  return result;
end;
$$;

-- Whether a guidance, depth, calendar or rule row belongs to the entry being
-- edited, as opposed to one the entry merely inherits from its crop.
create function private.crop_owns_row(p_table text, p_row jsonb, p_crop_id uuid, p_cultivar_id uuid)
returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(case
    when p_table in ('plant_guidance', 'plant_depths', 'plant_calendar_entries') then
      (p_row->>'crop_id')::uuid = p_crop_id
      and (p_row->>'cultivar_id')::uuid is not distinct from p_cultivar_id
    when p_table = 'rotation_rules' and p_cultivar_id is null then
      p_row->>'current_crop_id' = p_crop_id::text
    when p_table = 'rotation_rules' then p_row->>'current_cultivar_id' = p_cultivar_id::text
    when p_table = 'care_rules' and p_cultivar_id is null then p_row->>'crop_id' = p_crop_id::text
    when p_table = 'care_rules' then p_row->>'cultivar_id' = p_cultivar_id::text
    when p_cultivar_id is null then
      p_crop_id::text in (p_row->>'crop_a_id', p_row->>'crop_b_id')
    else p_cultivar_id::text in (p_row->>'cultivar_a_id', p_row->>'cultivar_b_id')
  end, false)
$$;

-- The last request that saved each crop, cultivar or family from its form, with what it was
-- answered: a retry after a lost answer gets the same answer (private.replayed). Kept for a
-- day, as a retry comes from the editor that lost its answer.
create table private.crop_saves (
  owner_id uuid primary key,
  request_id uuid not null,
  actor_id uuid not null,
  request_hash text not null,
  answer jsonb not null,
  saved_at timestamptz not null default now()
);

-- Saves the crop editor: the details of a crop (or of one cultivar when
-- p_cultivar_id is set) together with the guidance, depth, rule and calendar
-- rows the administrator changed, all or nothing.
--
-- p_changes items: { table, id, version, details, remove?, windows?,
--   source_id?, source_version? }. id is null for a new row. source_* names the
-- inherited row a cultivar override was based on, and must be unchanged.
-- Optional columns keep their value when the payload leaves them out.
--
-- Answers { version, crop_version, rows }: the versions of the entry and of its crop, and for
-- each change in order the { id, version } of its row, null for a row removed. The same request
-- sent again under its p_request_id writes nothing and gets the same answer.
create function public.save_crop(
  p_crop_id uuid, p_cultivar_id uuid, p_expected_version bigint, p_expected_crop_version bigint,
  p_details jsonb, p_changes jsonb, p_photo_path text default null, p_set_photo boolean default false,
  p_request_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  crop public.crops;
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
  entry_owner_id uuid := coalesce(p_cultivar_id, p_crop_id);
  written_row jsonb;
  written_rows jsonb := '[]';
  hash text;
  last_save private.crop_saves;
  answer jsonb;
begin
  perform private.require_catalogue_admin();
  if p_crop_id is null or p_expected_version is null or p_expected_crop_version is null
    or jsonb_typeof(p_details) is distinct from 'object' or jsonb_typeof(p_changes) is distinct from 'array'
    or jsonb_array_length(p_changes) > 1000 or (p_set_photo and p_cultivar_id is null) then
    raise exception 'Invalid crop draft' using errcode = '22023';
  end if;
  select * into crop from public.crops where id = p_crop_id for update;
  if not found then raise exception 'Crop was removed' using errcode = 'P0002'; end if;
  hash := private.request_hash(jsonb_build_object('crop', p_crop_id, 'cultivar', p_cultivar_id,
    'version', p_expected_version, 'crop_version', p_expected_crop_version, 'details', p_details,
    'changes', p_changes, 'photo', p_photo_path, 'set_photo', p_set_photo));
  select * into last_save from private.crop_saves where owner_id = entry_owner_id;
  if private.replayed(p_request_id, hash, last_save.request_id, last_save.actor_id, last_save.request_hash) then
    return last_save.answer;
  end if;
  if crop.version <> p_expected_crop_version then
    raise exception 'Crop changed; refresh before saving' using errcode = '40001';
  end if;
  if p_cultivar_id is not null then
    select * into cultivar from public.plant_cultivars
    where id = p_cultivar_id and crop_id = p_crop_id for update;
    if not found then raise exception 'Cultivar was removed' using errcode = 'P0002'; end if;
    if cultivar.version <> p_expected_version then
      raise exception 'Cultivar changed; refresh before saving' using errcode = '40001';
    end if;
    table_name := 'plant_cultivars';
    required := array['name', 'notes', 'plant_spacing_cm', 'row_spacing_cm', 'border_distance_cm',
      'living_mulch_enabled'];
  else
    if crop.version <> p_expected_version then
      raise exception 'Crop changed; refresh before saving' using errcode = '40001';
    end if;
    table_name := 'crops';
    required := array['name', 'notes', 'family_id', 'scientific_name', 'plant_spacing_cm', 'row_spacing_cm',
      'border_distance_cm', 'living_mulch_enabled'];
  end if;
  optional := array['moon_preference', 'formats'];
  select coalesce(array_agg(key), '{}') into written from jsonb_object_keys(p_details) key;
  if not written <@ (required || optional) or not required <@ written then
    raise exception 'Invalid detail fields' using errcode = '22023';
  end if;
  select string_agg(format('%I', key), ','), string_agg(format('v.%I', key), ',')
  into columns_sql, values_sql from unnest(written) key;
  execute format('update public.%I set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1) v) where id = $2',
    table_name, columns_sql, values_sql, table_name) using p_details, entry_owner_id;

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
        required := array['crop_id', 'cultivar_id', 'sun_requirement', 'tolerates_shade', 'rotation_years',
          'organic_feed_level', 'feed_in_planting_hole', 'reduce_water_before_harvest',
          'stop_water_before_harvest', 'watering_notes'];
        optional := array['seedbed_transplant_min_days', 'seedbed_transplant_max_days',
          'seedbed_survival_percent', 'preparation_category_id', 'base_compost_kg', 'base_manure_kg',
          'base_pellets_g', 'succession_days', 'succession_turns'];
      when 'plant_depths' then
        required := array['crop_id', 'cultivar_id', 'planting_method', 'depth_cm', 'notes'];
      when 'companion_rules' then
        required := array['family_a_id', 'crop_a_id', 'cultivar_a_id', 'family_b_id', 'crop_b_id',
          'cultivar_b_id', 'relationship', 'notes'];
      when 'rotation_rules' then
        required := array['current_family_id', 'current_crop_id', 'current_cultivar_id',
          'previous_family_id', 'previous_crop_id', 'previous_cultivar_id', 'relationship', 'notes'];
      when 'plant_calendar_entries' then
        required := array['crop_id', 'cultivar_id', 'calendar_profile_id', 'activity', 'planting_method',
          'notes'];
      when 'care_rules' then
        required := array['family_id', 'crop_id', 'cultivar_id', 'replaces_id', 'applies', 'kind', 'name',
          'notes', 'condition_notes', 'start_days', 'repeat_days', 'end_days', 'start_month', 'end_month',
          'product_category_id', 'source_url', 'mulch_advice', 'mulch_form', 'sowing_start_days', 'then_name',
          'then_days'];
      else raise exception 'Invalid crop editor table' using errcode = '22023';
    end case;
    if jsonb_typeof(payload) is distinct from 'object' then
      raise exception 'Invalid guidance fields' using errcode = '22023';
    end if;
    select coalesce(array_agg(key), '{}') into written from jsonb_object_keys(payload) key;
    if not written <@ (required || optional) or not required <@ written then
      raise exception 'Invalid guidance fields' using errcode = '22023';
    end if;

    if not private.crop_owns_row(table_name, payload, p_crop_id, p_cultivar_id) then
      raise exception 'Guidance belongs to a different entry' using errcode = '23514';
    end if;
    if item->>'source_id' is not null then
      execute format('select to_jsonb(t) from public.%I t where id = $1 for share', table_name)
        into source_row using (item->>'source_id')::uuid;
      if source_row is null then raise exception 'Inherited guidance was removed' using errcode = 'P0002'; end if;
      if (source_row->>'version')::bigint is distinct from (item->>'source_version')::bigint then
        raise exception 'Inherited guidance changed' using errcode = '40001';
      end if;
    end if;
    if entry_id is not null then
      execute format('select to_jsonb(t) from public.%I t where id = $1 for update', table_name)
        into loaded using entry_id;
      if loaded is null then raise exception 'Guidance was removed' using errcode = 'P0002'; end if;
      if (loaded->>'version')::bigint is distinct from (item->>'version')::bigint then
        raise exception 'Guidance changed' using errcode = '40001';
      end if;
      if not private.crop_owns_row(table_name, loaded, p_crop_id, p_cultivar_id) then
        raise exception 'Cannot edit inherited guidance' using errcode = '23514';
      end if;
    end if;

    written_row := null;
    if coalesce((item->>'remove')::boolean, false) then
      if entry_id is null then raise exception 'Missing guidance entry' using errcode = '22023'; end if;
      -- A calendar entry's windows go by foreign key, and its profile changes version.
      execute format('delete from public.%I where id = $1', table_name) using entry_id;
    elsif table_name = 'plant_calendar_entries' then
      select jsonb_build_object('id', saved.id, 'version', saved.version) into written_row
      from private.save_calendar_entry(entry_id, (item->>'version')::bigint, payload, item->'windows') saved;
    else
      select string_agg(format('%I', key), ','), string_agg(format('v.%I', key), ',')
      into columns_sql, values_sql from unnest(written) key;
      if entry_id is null then
        execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1) v
            returning jsonb_build_object(''id'', id, ''version'', version)',
          table_name, columns_sql, values_sql, table_name) into written_row using payload;
      else
        execute format('update public.%I set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1) v) where id = $2
            returning jsonb_build_object(''id'', id, ''version'', version)',
          table_name, columns_sql, values_sql, table_name) into written_row using payload, entry_id;
      end if;
    end if;
    -- An entry's own version of an inherited care rule starts with the translations of the
    -- words it kept, so a change of timing alone does not put the rule back in English.
    if table_name = 'care_rules' and entry_id is null and item->>'source_id' is not null
      and written_row is not null and (payload->>'applies')::boolean then
      insert into public.catalogue_translations(entity, entry_id, locale, fields, source_fields, source_version)
      select 'care_rules', (written_row->>'id')::uuid, kept.locale, kept.fields,
        jsonb_build_object('name', payload->>'name', 'notes', payload->>'notes',
          'condition_notes', payload->>'condition_notes', 'then_name', payload->>'then_name'),
        (written_row->>'version')::bigint
      from (
        select t.locale, (select jsonb_object_agg(f.key, f.value) from jsonb_each(t.fields) f
          where payload->>f.key is not distinct from t.source_fields->>f.key) as fields
        from public.catalogue_translations t
        where t.entity = 'care_rules' and t.entry_id = (item->>'source_id')::uuid
      ) kept
      where kept.fields is not null;
    end if;
    written_rows := written_rows || jsonb_build_array(written_row);
  end loop;

  if p_set_photo then
    update public.plant_cultivars set photo_path = p_photo_path
    where id = p_cultivar_id and photo_path is distinct from p_photo_path;
  end if;

  -- Read last: a row that describes the entry raises its version.
  answer := jsonb_build_object(
    'version', coalesce((select version from public.plant_cultivars where id = p_cultivar_id),
      (select version from public.crops where id = p_crop_id)),
    'crop_version', (select version from public.crops where id = p_crop_id),
    'rows', written_rows);
  delete from private.crop_saves where saved_at < now() - interval '1 day' or owner_id = entry_owner_id;
  if p_request_id is not null then
    insert into private.crop_saves(owner_id, request_id, actor_id, request_hash, answer)
    values (entry_owner_id, p_request_id, (select auth.uid()), hash, answer);
  end if;
  return answer;
end;
$$;

-- Saves a family from its form: its details and the care rules the
-- administrator changed, all or nothing.
--
-- p_changes items: { id, version, details, remove? }. id is null for a new rule.
-- A rule of a family replaces nothing, so it has no inherited row to name.
--
-- Answers { family, rows }: the family as saved, and each rule written with its
-- id and version in the order of p_changes, null for a rule removed. The same
-- request sent again under its p_request_id writes nothing and gets the same answer.
create function public.save_family(
  p_family_id uuid, p_expected_version bigint, p_details jsonb, p_changes jsonb, p_request_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  detail_keys constant text[] := array['name', 'notes', 'plant_spacing_cm', 'row_spacing_cm', 'green_manure_note'];
  rule_keys constant text[] := array['family_id', 'crop_id', 'cultivar_id', 'replaces_id', 'applies', 'kind',
    'name', 'notes', 'condition_notes', 'start_days', 'repeat_days', 'end_days', 'start_month', 'end_month',
    'product_category_id', 'source_url', 'mulch_advice', 'mulch_form', 'sowing_start_days', 'then_name',
    'then_days'];
  written text[];
  item jsonb;
  payload jsonb;
  entry_id uuid;
  loaded public.care_rules;
  written_row jsonb;
  written_rows jsonb := '[]';
  hash text;
  last_save private.crop_saves;
  answer jsonb;
begin
  perform private.require_catalogue_admin();
  if p_family_id is null or p_expected_version is null or jsonb_typeof(p_details) is distinct from 'object'
    or jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes) > 1000 then
    raise exception 'Invalid family draft' using errcode = '22023';
  end if;
  select coalesce(array_agg(key), '{}') into written from jsonb_object_keys(p_details) key;
  if not (written <@ detail_keys and detail_keys <@ written) then
    raise exception 'Invalid detail fields' using errcode = '22023';
  end if;
  perform 1 from public.plant_families where id = p_family_id for update;
  if not found then raise exception 'Family was removed' using errcode = 'P0002'; end if;
  hash := private.request_hash(jsonb_build_object('family', p_family_id, 'version', p_expected_version,
    'details', p_details, 'changes', p_changes));
  select * into last_save from private.crop_saves where owner_id = p_family_id;
  if private.replayed(p_request_id, hash, last_save.request_id, last_save.actor_id, last_save.request_hash) then
    return last_save.answer;
  end if;
  update public.plant_families set (name, notes, plant_spacing_cm, row_spacing_cm, green_manure_note) =
    (select v.name, v.notes, v.plant_spacing_cm, v.row_spacing_cm, v.green_manure_note
      from jsonb_populate_record(null::public.plant_families, p_details) v)
  where id = p_family_id and version = p_expected_version;
  if not found then
    raise exception 'Family changed; refresh before saving' using errcode = '40001';
  end if;

  if exists (select 1 from jsonb_array_elements(p_changes) c where c->>'id' is not null
    group by c->>'id' having count(*) > 1) then
    raise exception 'Duplicate draft entries' using errcode = '22023';
  end if;
  for item in select jsonb_array_elements(p_changes) loop
    payload := item->'details';
    entry_id := (item->>'id')::uuid;
    if jsonb_typeof(payload) is distinct from 'object' then
      raise exception 'Invalid care fields' using errcode = '22023';
    end if;
    select coalesce(array_agg(key), '{}') into written from jsonb_object_keys(payload) key;
    if not (written <@ rule_keys and rule_keys <@ written) then
      raise exception 'Invalid care fields' using errcode = '22023';
    end if;
    if payload->>'family_id' is distinct from p_family_id::text then
      raise exception 'Care belongs to a different entry' using errcode = '23514';
    end if;
    if entry_id is not null then
      select * into loaded from public.care_rules where id = entry_id for update;
      if not found then raise exception 'Care was removed' using errcode = 'P0002'; end if;
      if loaded.version is distinct from (item->>'version')::bigint then
        raise exception 'Care changed' using errcode = '40001';
      end if;
      if loaded.family_id is distinct from p_family_id then
        raise exception 'Care belongs to a different entry' using errcode = '23514';
      end if;
    end if;

    written_row := null;
    if coalesce((item->>'remove')::boolean, false) then
      if entry_id is null then raise exception 'Missing care entry' using errcode = '22023'; end if;
      delete from public.care_rules where id = entry_id;
    elsif entry_id is null then
      insert into public.care_rules(family_id, crop_id, cultivar_id, replaces_id, applies, kind, name, notes,
        condition_notes, start_days, repeat_days, end_days, start_month, end_month, product_category_id, source_url,
        mulch_advice, mulch_form, sowing_start_days, then_name, then_days)
      select v.family_id, v.crop_id, v.cultivar_id, v.replaces_id, v.applies, v.kind, v.name, v.notes,
        v.condition_notes, v.start_days, v.repeat_days, v.end_days, v.start_month, v.end_month,
        v.product_category_id, v.source_url, v.mulch_advice, v.mulch_form, v.sowing_start_days, v.then_name,
        v.then_days
      from jsonb_populate_record(null::public.care_rules, payload) v
      returning jsonb_build_object('id', id, 'version', version) into written_row;
    else
      update public.care_rules set (applies, kind, name, notes, condition_notes, start_days, repeat_days, end_days,
        start_month, end_month, product_category_id, source_url, mulch_advice, mulch_form, sowing_start_days,
        then_name, then_days) =
        (select v.applies, v.kind, v.name, v.notes, v.condition_notes, v.start_days, v.repeat_days, v.end_days,
          v.start_month, v.end_month, v.product_category_id, v.source_url, v.mulch_advice, v.mulch_form,
          v.sowing_start_days, v.then_name, v.then_days
        from jsonb_populate_record(null::public.care_rules, payload) v)
      where id = entry_id
      returning jsonb_build_object('id', id, 'version', version) into written_row;
    end if;
    written_rows := written_rows || jsonb_build_array(written_row);
  end loop;

  -- Read last: a care rule that changes raises the version of its family.
  answer := jsonb_build_object(
    'family', (select jsonb_build_object('id', f.id, 'name', f.name, 'notes', f.notes,
        'plant_spacing_cm', f.plant_spacing_cm, 'row_spacing_cm', f.row_spacing_cm,
        'green_manure_note', f.green_manure_note, 'version', f.version)
      from public.plant_families f where f.id = p_family_id),
    'rows', written_rows);
  delete from private.crop_saves where saved_at < now() - interval '1 day' or owner_id = p_family_id;
  if p_request_id is not null then
    insert into private.crop_saves(owner_id, request_id, actor_id, request_hash, answer)
    values (p_family_id, p_request_id, (select auth.uid()), hash, answer);
  end if;
  return answer;
end;
$$;

grant execute on function
  public.stage_catalogue_photo(uuid),
  public.delete_plant_family(uuid, bigint), public.delete_crop(uuid, bigint),
  public.delete_cultivar(uuid, bigint), public.delete_mulch_category(uuid, bigint),
  public.delete_mulch_type(uuid, bigint), public.delete_product_category(uuid, bigint),
  public.delete_seed_mixture(uuid, bigint),
  public.save_seed_mixture(uuid, bigint, jsonb, jsonb),
  public.save_catalogue_translations(text, uuid, bigint, jsonb),
  public.save_crop(uuid, uuid, bigint, bigint, jsonb, jsonb, text, boolean, uuid),
  public.save_family(uuid, bigint, jsonb, jsonb, uuid)
to authenticated;
