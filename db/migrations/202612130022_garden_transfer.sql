-- Garden export and import: one garden as a file, and a new garden from it.
--
-- The export holds what was entered, with its dates and in its order. It leaves
-- out who the garden is shared with, its calendar link, the answers kept for
-- retries, recovery copies and the ids of deleted notes. Photos travel beside
-- it: a note, an activity, a record or a day of work names its photos and the
-- browser carries the files.
--
-- The import never touches a garden that exists. It makes a new one, owned by
-- the caller, under an id the browser chose, and writes all of it or nothing.
-- The file is untrusted: the checks of the tables stay on, and what the tables
-- leave to the functions that normally write them is checked here.
--
-- The file names its format, `formatVersion` 2, and the import reads that one.
-- A change to what the export holds needs a new number, and the import then
-- says which numbers it still reads. Format 1 wrote the numbers of the areas
-- inside the titles and the lines of the work, where format 2 has their mark
-- and the numbers beside them (see the area_numbers migration): a file of
-- format 1 is refused.

-- ---------------------------------------------------------------------------
-- Export
-- ---------------------------------------------------------------------------

-- Every row is its table's columns but those that say which garden, which
-- request or which account, and the order columns, which the lists' own order
-- stands for. `mine` marks what the person exporting made. A deleted record is
-- left out, unless a completed activity still shows its words.
create function public.export_garden(p_garden_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' set statement_timeout = '60s' as $$
declare
  garden public.gardens := private.garden_for(p_garden_id);
  me uuid := (select auth.uid());
  common constant text[] := array['garden_id', 'last_request_id', 'last_request_actor', 'last_request_hash'];
begin
  return jsonb_build_object('format', 'myco-garden', 'formatVersion', 2, 'exportedAt', now(),
    'garden', jsonb_build_object('name', garden.name, 'width_cm', garden.width_cm, 'length_cm', garden.length_cm,
      'location', garden.location),
    'drafts', (select coalesce(jsonb_agg(to_jsonb(d) - common - array['created_by', 'missed_areas']
        || jsonb_build_object('mine', d.created_by is not distinct from me) order by d.created_at, d.id), '[]')
      from public.garden_drafts d where d.garden_id = garden.id),
    'draftActivities', (select coalesce(jsonb_agg(to_jsonb(p) - common order by p.draft_id), '[]')
      from public.garden_draft_activities p where p.garden_id = garden.id),
    'records', (select coalesce(jsonb_agg(to_jsonb(r) - common - array['record_order', 'actor_id', 'bed_name']
        || jsonb_build_object('mine', r.actor_id is not distinct from me, 'photos', (select coalesce(jsonb_agg(split_part(w.photo_path, '/', 2) order by w.photo_order), '[]')
          from public.garden_work_photos w where w.record_id = r.id)) order by r.record_order), '[]')
      from public.garden_records r where r.garden_id = garden.id and (r.deleted_at is null
        or exists (select 1 from public.garden_activities a where a.completion_record_id = r.id))),
    'activities', (select coalesce(jsonb_agg(to_jsonb(a) - common
        - array['activity_order', 'completed_transplant_count']
        || jsonb_build_object('photos', (select coalesce(jsonb_agg(split_part(w.photo_path, '/', 2) order by w.photo_order), '[]')
          from public.garden_work_photos w where w.activity_id = a.id)) order by a.activity_order), '[]')
      from public.garden_activities a where a.garden_id = garden.id),
    'seedbedEvents', (select coalesce(jsonb_agg(to_jsonb(e) - common - 'event_order' order by e.event_order), '[]')
      from public.garden_seedbed_events e where e.garden_id = garden.id),
    'dayPhotos', (select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'bed_id', d.bed_id, 'photos', d.photos)
        order by d.day, d.bed_id nulls first), '[]')
      from (select day, bed_id, jsonb_agg(split_part(photo_path, '/', 2) order by photo_order) as photos
        from public.garden_day_photos where garden_id = garden.id group by day, bed_id) d),
    'composterReadings', (select coalesce(jsonb_agg(to_jsonb(c) - common
        - array['reading_order', 'actor_id', 'request_hash']
        || jsonb_build_object('mine', c.actor_id is not distinct from me) order by c.reading_order), '[]')
      from public.garden_composter_readings c where c.garden_id = garden.id),
    'notes', (select coalesce(jsonb_agg(to_jsonb(n) - common - array['author_id', 'photo_path']
        || jsonb_build_object('mine', n.author_id is not distinct from me,
          'photo', split_part(n.photo_path, '/', 2)) order by n.created_at, n.id), '[]')
      from public.garden_notes n where n.garden_id = garden.id),
    'careMarks', (select coalesce(jsonb_agg(to_jsonb(m) - common - array['mark_order', 'actor_id']
        || jsonb_build_object('mine', m.actor_id is not distinct from me) order by m.mark_order), '[]')
      from public.garden_care_marks m where m.garden_id = garden.id));
end;
$$;

-- ---------------------------------------------------------------------------
-- Photos of a garden still to import
-- ---------------------------------------------------------------------------

-- Reserves the path of a photo of the garden about to be imported, before its
-- upload. The caller may send it again for the garden their import made.
create function public.stage_import_photo(p_garden_id uuid, p_photo_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.gardens where id = p_garden_id and owner_id <> (select auth.uid())) then
    raise exception 'Garden is unavailable' using errcode = '42501';
  end if;
  return private.stage_photo(p_garden_id::text || '/' || p_photo_id::text, p_garden_id);
end;
$$;

-- Storage accepts it from the person who staged it, until the garden exists. A
-- catalogue photo has no garden and is not one of these.
create function private.can_upload_import_photo(p_path text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.photo_uploads u
  where u.path = p_path and u.uploader_id = (select auth.uid())
    and u.state = 'staged' and u.collect_after > now() and u.garden_id is not null
    and not exists (select 1 from public.gardens g where g.id = u.garden_id)
  for share of u;
  return found;
end;
$$;
grant execute on function private.can_upload_import_photo(text) to authenticated;

create policy import_photo_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'garden-note-images' and private.can_upload_import_photo(name));

-- ---------------------------------------------------------------------------
-- Checks of what the tables do not check
-- ---------------------------------------------------------------------------

-- Whether every value is a whole number from 0 to the largest an integer
-- column holds.
create function private.valid_counts(variadic p_values jsonb[]) returns boolean
language plpgsql immutable set search_path = '' as $$
declare value jsonb;
begin
  foreach value in array p_values loop
    if jsonb_typeof(value) is distinct from 'number' then return false; end if;
    if value::numeric <> trunc(value::numeric) or value::numeric not between 0 and private.max_integer() then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

-- Whether the planner's own check accepts these fields on a row of a type: it
-- has the rules of transplant positions, seedbed lines and green manure cuts.
create function private.valid_planner_fields(p_type text, p_fields jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select private.valid_draft_activities(jsonb_build_array(jsonb_build_object('id', 'row', 'activityType', p_type,
    'bedId', '', 'plannedDate', '', 'title', '', 'notes', '') || p_fields))
$$;

create function private.valid_positions(p_positions jsonb, p_seedbed_count jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select private.valid_planner_fields('transplant', jsonb_build_object('transplantBatch', jsonb_build_object(
    'cropKey', 'crop', 'source', 'seedbed', 'positions', p_positions, 'seedbedCount', p_seedbed_count)))
$$;

create function private.valid_seedbed_line(p_line jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select private.valid_planner_fields('seedbed_sowing', jsonb_build_object('sowingBatchId', 'batch',
    'sowingLines', jsonb_build_array(p_line)))
$$;

-- Whether a change is one the plan it was scheduled from makes: what it leads
-- to is what the plan's copy shows there. `before` is only compared with the
-- garden, never drawn, so its kind of value is enough.
create function private.valid_stored_change(p_change jsonb, p_plan jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  facet text := p_change->>'facet';
  bed jsonb := private.scene_bed(p_plan, p_change->>'bed');
  area jsonb;
  leads_to jsonb;
  bounds jsonb;
begin
  if jsonb_typeof(p_change) is distinct from 'object'
    or p_change - array['facet', 'bed', 'area', 'before', 'after', 'bounds', 'composter', 'cropKey', 'transplantBatch',
      'layer', 'positions', 'leaves'] <> '{}'::jsonb
    or jsonb_typeof(p_change->'before') is null
    or jsonb_typeof(p_change->'before') not in (case when facet = 'mulch' then 'array' else 'object' end, 'null')
    or (facet in ('garden', 'composter')) is distinct from (p_change->>'bed' is null)
    or (facet in ('garden', 'bed', 'composter')) is distinct from (p_change->>'area' is null)
    or length(p_change->>'bed') > 128 or length(p_change->>'area') > 128
    or (facet = 'composter') is distinct from (p_change ? 'composter')
    or (facet = 'transplant-positions') is distinct from (p_change ? 'transplantBatch')
    or (facet in ('transplant-positions', 'crop-sowing')) is distinct from (p_change ? 'cropKey')
    or (facet in ('crop-sowing', 'plant-removal')) is distinct from (p_change ? 'positions')
    or (p_change ? 'layer' and (facet <> 'mulch' or p_change#>>'{layer,number}' !~ '^[1-8]$'
      or p_change#>>'{layer,of}' !~ '^[2-8]$' or (p_change->'layer') - array['number', 'of'] <> '{}'::jsonb
      or p_change#>'{layer,number}' > p_change#>'{layer,of}') is not false) then return false; end if;
  select value into area from jsonb_array_elements(private.bed_areas(bed)) where value->>'id' = p_change->>'area';
  -- What clears an area the plan no longer has: all its plants, or all its mulch.
  if p_change ? 'leaves' then
    return p_change->'leaves' = 'true' and facet in ('crop', 'mulch') and not p_change ? 'layer'
      and bed is not null and area is null and p_change->'before' <> 'null'
      and p_change->'after' = case when facet = 'mulch' then '[]'::jsonb else 'null' end
      and p_change#>'{bounds,bed}' = private.bounds(bed)
      and private.bounds(p_change#>'{bounds,area}') = p_change#>'{bounds,area}'
      and not exists (select 1 from jsonb_each(p_change#>'{bounds,area}') where jsonb_typeof(value) <> 'number')
      and (p_change->'bounds') - array['bed', 'area'] = '{}'::jsonb;
  end if;
  if facet in ('crop', 'mulch', 'transplant-positions', 'crop-sowing', 'plant-removal') then
    if area is null then return false; end if;
    bounds := jsonb_build_object('area', private.bounds(area), 'bed', private.bounds(bed));
  end if;
  case facet
    when 'garden' then leads_to := p_plan->'dimensions';
    when 'bed' then leads_to := bed - 'areaPlan';
    when 'composter' then
      select value into leads_to from jsonb_array_elements(coalesce(p_plan->'composters', '[]'))
        where value->>'id' = p_change->>'composter';
    when 'area', 'prepare-area' then leads_to := private.bounds(area);
    when 'crop' then leads_to := private.planned_crop(area);
    when 'plant-removal' then
      -- Some of the plants the plan takes out of the area, which keeps its crop.
      leads_to := private.position_crop(private.area_crop(area));
      if p_change->'positions' = '[]' or not private.valid_positions(p_change->'positions', '0')
        or coalesce(area->'removedPlantPositions' @> (p_change->'positions'), false) is not true then return false; end if;
    when 'mulch' then
      if p_change ? 'layer' and p_change#>'{layer,of}' <> to_jsonb(jsonb_array_length(area->'mulch')) then return false; end if;
      leads_to := private.first_items(area->'mulch', coalesce((p_change#>>'{layer,number}')::integer, 8));
    when 'transplant-positions' then
      leads_to := private.position_crop(private.area_crop(area));
      if p_change->'cropKey' is distinct from p_change#>'{transplantBatch,cropKey}'
        or not private.valid_planner_fields('transplant', jsonb_build_object('transplantBatch',
          p_change->'transplantBatch')) then return false; end if;
    when 'crop-sowing' then
      leads_to := private.position_crop(private.area_crop(area));
      if p_change->'positions' = '[]' or not private.valid_positions(p_change->'positions', '0')
        or exists (select 1 from jsonb_array_elements_text(p_change->'positions') p(id)
          where not exists (select 1 from private.transplant_positions(area) slot
            where slot.position_id = p.id and slot.crop_key = p_change->>'cropKey')) then return false; end if;
    when 'green-manure-cut' then leads_to := null;
    else return false;
  end case;
  return nullif(p_change->'after', 'null') is not distinct from leads_to
    and nullif(p_change->'bounds', 'null') is not distinct from bounds;
end;
$$;

-- What scheduling and completion write into an activity beyond its table's checks.
create function private.valid_stored_activity(p_activity public.garden_activities) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  cut jsonb := p_activity.green_manure_cut;
begin
  if length(p_activity.bed_id) > 128 or length(p_activity.area_id) > 128 or length(p_activity.bed_name) > 100
    or not private.valid_notes(coalesce(p_activity.completed_notes, ''))
    -- What was scheduled from a draft has its changes, care and other work added without one has an
    -- empty list of them, and what was only ever recorded has none.
    or (p_activity.planned_snapshot is not null and p_activity.activity_changes is null)
    or (p_activity.planned_snapshot is null and p_activity.activity_changes is not null
      and not (p_activity.activity_changes = '[]' and p_activity.activity_type in ('care', 'other')
        and p_activity.source_draft_id is null))
    or (p_activity.status <> 'completed' and num_nonnulls(p_activity.completed_notes, p_activity.completion_record_id,
      p_activity.completed_transplant_positions) > 0)
    or num_nonnulls(p_activity.completed_transplant_positions, p_activity.completed_transplant_seedbed_count) = 1
    or (p_activity.completed_transplant_positions is not null and (p_activity.activity_type <> 'transplant'
      or not private.valid_positions(p_activity.completed_transplant_positions,
        to_jsonb(p_activity.completed_transplant_seedbed_count)))) then return false; end if;
  if p_activity.activity_changes is not null then
    if jsonb_typeof(p_activity.activity_changes) <> 'array' then return false; end if;
    if exists (select 1 from jsonb_array_elements(p_activity.activity_changes) change
      where private.valid_stored_change(change, p_activity.planned_snapshot) is not true) then return false; end if;
  end if;
  if exists (select 1 from jsonb_array_elements(p_activity.seedbed_lines) line
    where private.valid_seedbed_line(line) is not true) then return false; end if;
  return cut is null or (jsonb_typeof(cut) = 'object' and p_activity.activity_type = 'mulch'
    and private.valid_planner_fields('mulch', jsonb_build_object('greenManureCut', cut - 'material'))
    and private.valid_mulch_layer(jsonb_build_object('id', 'cut', 'material', cut->'material')));
end;
$$;

-- The areas the plants of one crop stood in, with how many there were.
create function private.valid_outcome_areas(p_areas jsonb, p_count jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare place jsonb; total integer := 0;
begin
  if jsonb_typeof(p_areas) is distinct from 'array' then return false; end if;
  for place in select value from jsonb_array_elements(p_areas) loop
    if jsonb_typeof(place) <> 'object' or place - array['areaId', 'positions', 'count'] <> '{}'::jsonb
      or jsonb_typeof(place->'areaId') is distinct from 'string' or length(place->>'areaId') > 128
      or not private.valid_positions(place->'positions', '0')
      or place->'count' is distinct from to_jsonb(jsonb_array_length(place->'positions')) then return false; end if;
    total := total + jsonb_array_length(place->'positions');
  end loop;
  return total > 0 and p_count is not distinct from to_jsonb(total)
    and (select count(distinct value->>'areaId') from jsonb_array_elements(p_areas)) = jsonb_array_length(p_areas);
end;
$$;

-- What the outcome function writes into a record.
create function private.valid_stored_record(p_record public.garden_records) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  outcome jsonb := p_record.plant_outcome;
  item jsonb;
begin
  if length(p_record.bed_id) > 128 then return false; end if;
  if outcome is not null then
    if jsonb_typeof(outcome) <> 'object' or p_record.kind <> 'bed'
      or outcome - array['layoutId', 'layoutVersion', 'occurredOn', 'kind', 'groups'] <> '{}'::jsonb
      or not private.valid_counts(outcome->'layoutVersion')
      or not private.valid_day(outcome->'occurredOn')
      or coalesce(outcome->>'kind', '') not in ('picked', 'harvested', 'dead', 'finished')
      or jsonb_typeof(outcome->'groups') is distinct from 'array' then return false; end if;
    if jsonb_array_length(outcome->'groups') = 0 then return false; end if;
    for item in select value from jsonb_array_elements(outcome->'groups') loop
      if jsonb_typeof(item) <> 'object'
        or item - array['cropKey', 'areas', 'weightGrams', 'crop', 'count'] <> '{}'::jsonb
        or not private.valid_plant_snapshot(item->'crop')
        or item->>'cropKey' is distinct from private.seedbed_crop_key(item->'crop')
        or not private.valid_outcome_areas(item->'areas', item->'count')
        or not (item ? 'weightGrams')
        or (item->'weightGrams' <> 'null' and (outcome->>'kind' not in ('picked', 'harvested') or not private.valid_counts(item->'weightGrams')
          or (item->>'weightGrams')::numeric not between 1 and 1000000000)) then return false; end if;
    end loop;
  end if;
  return true;
end;
$$;

-- What a sowing, a transplant or an adjustment writes into the seedbed.
create function private.valid_stored_seedbed_event(
  p_event public.garden_seedbed_events, p_activity public.garden_activities
) returns boolean
language plpgsql immutable set search_path = '' as $$
declare change jsonb;
begin
  if p_activity.status <> 'completed' or p_activity.activity_type <> p_event.kind
    or p_activity.completion_record_id is distinct from p_event.record_id then return false; end if;
  for change in select value from jsonb_array_elements(p_event.changes) loop
    if jsonb_typeof(change) <> 'object'
      or change - array['crop', 'sown', 'transplanted', 'lost', 'discarded', 'area'] <> '{}'::jsonb
      or not private.valid_counts(change->'sown', change->'transplanted', change->'lost', change->'discarded')
      or not private.valid_seedbed_line(jsonb_build_object('crop', change->'crop', 'planned', 1, 'buffer', 0,
        'sources', case when change ? 'area' then jsonb_build_array(change->'area') else '[]'::jsonb end)) then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Import
-- ---------------------------------------------------------------------------

-- The id a row of the file gets in the garden made from it: always the same for
-- the same two ids, so links between rows hold wherever they are written, and
-- never the id of a row of another garden.
create function private.imported_id(p_garden_id uuid, p_id uuid) returns uuid
language sql immutable strict set search_path = '' as $$
  select left(encode(sha256(convert_to(p_garden_id::text || p_id::text, 'UTF8')), 'hex'), 32)::uuid
$$;

-- The planner's rows of a draft in the new garden. A row's id, and the sowing a
-- cut names, may be those of an activity, which has a new id.
create function private.imported_planner_rows(p_garden_id uuid, p_rows jsonb, p_activity_ids uuid[]) returns jsonb
language sql immutable set search_path = '' as $$
  with ids as (select id::text as old, private.imported_id(p_garden_id, id) as new from unnest(p_activity_ids) id)
  select coalesce(jsonb_agg(item
    || coalesce((select jsonb_build_object('id', new) from ids where old = item->>'id'), '{}')
    || coalesce((select jsonb_build_object('greenManureCut', (item->'greenManureCut')
      || jsonb_build_object('sowingId', new)) from ids where old = item#>>'{greenManureCut,sowingId}'), '{}')
    order by n), '[]')
  from jsonb_array_elements(p_rows) with ordinality as rows(item, n)
$$;

-- Makes a garden of the caller's from an export. `p_garden_id` is new, chosen by
-- the browser, which has already uploaded the photos under it. Sent again after
-- a lost answer, it answers the garden the first call made.
create function public.import_garden(p_garden_id uuid, p_time_zone text, p_data jsonb) returns public.gardens
language plpgsql security definer set search_path = '' set statement_timeout = '60s' as $$
declare
  me uuid := (select auth.uid());
  today date := private.today_in(p_time_zone);
  garden public.gardens;
  section text;
  activity_ids uuid[];
begin
  if jsonb_typeof(p_data) is distinct from 'object' or p_data->>'format' is distinct from 'myco-garden'
    or p_data->'formatVersion' is distinct from '2'::jsonb then
    raise exception 'This file is not a Myco garden this version reads' using errcode = '22023';
  end if;
  foreach section in array array['drafts', 'draftActivities', 'records', 'activities', 'seedbedEvents',
    'composterReadings', 'notes', 'dayPhotos', 'careMarks'] loop
    if jsonb_typeof(p_data->section) is distinct from 'array' then
      raise exception 'The file has no list of %', section using errcode = '22023';
    end if;
  end loop;

  insert into public.gardens(id, owner_id, name, width_cm, length_cm, location)
  select p_garden_id, me, btrim(g.name), g.width_cm, g.length_cm, g.location
  from jsonb_populate_record(null::public.gardens, p_data->'garden') g
  on conflict (id) do nothing returning * into garden;
  if not found then
    select * into garden from public.gardens where id = p_garden_id and owner_id = me;
    if not found then raise exception 'Garden is unavailable' using errcode = '42501'; end if;
    return garden;
  end if;

  -- Each list is written in its order, which numbers its rows anew.
  insert into public.garden_drafts(id, garden_id, title, document, version, closed_at, created_by, created_at,
    updated_at, last_request_id, last_request_hash)
  select private.imported_id(garden.id, d.id), garden.id, d.title, d.document, d.version, d.closed_at,
    case when item->'mine' = 'true' then me end, d.created_at, d.updated_at, gen_random_uuid(), 'imported'
  from jsonb_array_elements(p_data->'drafts') with ordinality as items(item, n),
    jsonb_populate_record(null::public.garden_drafts, item) d order by n;

  select coalesce(array_agg((item->>'id')::uuid), '{}') into activity_ids
  from jsonb_array_elements(p_data->'activities') item;
  insert into public.garden_draft_activities(draft_id, garden_id, activities, version, last_request_id,
    last_request_hash)
  select private.imported_id(garden.id, p.draft_id), garden.id,
    private.imported_planner_rows(garden.id, p.activities, activity_ids), p.version, gen_random_uuid(), 'imported'
  from jsonb_populate_recordset(null::public.garden_draft_activities, p_data->'draftActivities') p;

  insert into public.garden_records(id, garden_id, record_date, kind, bed_id, title, area_numbers, notes, scene,
    plant_outcome, activity_planned_date, source_draft_id, source_draft_version, version, actor_id,
    recorded_at, updated_at, deleted_at)
  select private.imported_id(garden.id, r.id), garden.id, r.record_date, r.kind, r.bed_id, r.title, r.area_numbers,
    r.notes, r.scene,
    case when jsonb_typeof(r.plant_outcome) = 'object' then r.plant_outcome
      || jsonb_build_object('layoutId', private.imported_id(garden.id, (r.plant_outcome->>'layoutId')::uuid))
      else r.plant_outcome end,
    r.activity_planned_date, private.imported_id(garden.id, r.source_draft_id),
    r.source_draft_version, r.version, case when item->'mine' = 'true' then me end, r.recorded_at, r.updated_at,
    r.deleted_at
  from jsonb_array_elements(p_data->'records') with ordinality as items(item, n),
    jsonb_populate_record(null::public.garden_records, item) r order by n;

  insert into public.garden_activities(id, garden_id, activity_type, status, version, bed_id, bed_name, area_id,
    area_number, area_numbers, planned_date, title, notes, work_recap, work_items, amendments, completed_amendments, care, source_draft_id, source_draft_version,
    planned_snapshot, activity_changes, seedbed_lines, sowing_batch_id, green_manure_sowing, green_manure_cut,
    green_manure_sowing_id, completed_date, completed_notes, completion_record_id, completed_transplant_positions,
    completed_transplant_seedbed_count, created_at, updated_at, last_request_id)
  select private.imported_id(garden.id, a.id), garden.id, a.activity_type, a.status, a.version, a.bed_id, a.bed_name,
    a.area_id, a.area_number, a.area_numbers, a.planned_date, a.title, a.notes, a.work_recap, a.work_items, a.amendments,
    a.completed_amendments, a.care,
    private.imported_id(garden.id, a.source_draft_id), a.source_draft_version, a.planned_snapshot, a.activity_changes,
    a.seedbed_lines, a.sowing_batch_id, a.green_manure_sowing, case when jsonb_typeof(a.green_manure_cut) = 'object'
      then a.green_manure_cut || jsonb_build_object('sowingId',
        private.imported_id(garden.id, (a.green_manure_cut->>'sowingId')::uuid)) else a.green_manure_cut end,
    private.imported_id(garden.id, a.green_manure_sowing_id), a.completed_date, a.completed_notes,
    private.imported_id(garden.id, a.completion_record_id), a.completed_transplant_positions,
    a.completed_transplant_seedbed_count, a.created_at, a.updated_at, gen_random_uuid()
  from jsonb_array_elements(p_data->'activities') with ordinality as items(item, n),
    jsonb_populate_record(null::public.garden_activities, item) a order by n;

  perform private.add_work_photo(garden.id,
    case when lists.name = 'activities' then private.imported_id(garden.id, (item->>'id')::uuid) end,
    case when lists.name = 'records' then private.imported_id(garden.id, (item->>'id')::uuid) end,
    garden.id::text || '/' || photo.id::uuid, photo.n)
  from unnest(array['activities', 'records']) lists(name), jsonb_array_elements(p_data->lists.name) item,
    jsonb_array_elements_text(item->'photos') with ordinality as photo(id, n);
  perform private.add_day_photo(garden.id, (item->>'day')::date, item->>'bed_id',
    garden.id::text || '/' || photo.id::uuid, photo.n)
  from jsonb_array_elements(p_data->'dayPhotos') item,
    jsonb_array_elements_text(item->'photos') with ordinality as photo(id, n);

  insert into public.garden_seedbed_events(id, garden_id, activity_id, record_id, event_date, kind, notes, changes,
    deleted_at)
  select private.imported_id(garden.id, e.id), garden.id, private.imported_id(garden.id, e.activity_id),
    private.imported_id(garden.id, e.record_id), e.event_date, e.kind, e.notes, e.changes, e.deleted_at
  from jsonb_array_elements(p_data->'seedbedEvents') with ordinality as items(item, n),
    jsonb_populate_record(null::public.garden_seedbed_events, item) e order by n;

  insert into public.garden_composter_readings(id, garden_id, composter_id, percent, recorded_at, actor_id, request_hash)
  select private.imported_id(garden.id, c.id), garden.id, c.composter_id, c.percent, c.recorded_at,
    case when item->'mine' = 'true' then me end, 'imported'
  from jsonb_array_elements(p_data->'composterReadings') with ordinality as items(item, n),
    jsonb_populate_record(null::public.garden_composter_readings, item) c order by n;

  perform private.attach_photo(garden.id::text || '/' || (item->>'photo')::uuid, garden.id)
  from jsonb_array_elements(p_data->'notes') item where item->>'photo' is not null;
  insert into public.garden_notes(id, garden_id, target_kind, target_id, bed_id, target_label, observed_on, body,
    category, photo_path, version, author_id, created_at, last_request_id, last_request_hash)
  select private.imported_id(garden.id, o.id), garden.id, o.target_kind, o.target_id, o.bed_id, o.target_label,
    o.observed_on, o.body, o.category, garden.id::text || '/' || (item->>'photo')::uuid, o.version,
    case when item->'mine' = 'true' then me end, o.created_at, gen_random_uuid(), 'imported'
  from jsonb_array_elements(p_data->'notes') with ordinality as items(item, n),
    jsonb_populate_record(null::public.garden_notes, item) o order by n;

  insert into public.garden_care_marks(id, garden_id, kind, rule_id, crop_id, bed_id, area_ids, day, actor_id,
    created_at)
  select private.imported_id(garden.id, m.id), garden.id, m.kind, m.rule_id, m.crop_id, m.bed_id, m.area_ids, m.day,
    case when item->'mine' = 'true' then me end, m.created_at
  from jsonb_array_elements(p_data->'careMarks') with ordinality as items(item, n),
    jsonb_populate_record(null::public.garden_care_marks, item) m order by n;

  if exists (select 1 from public.garden_activities a
      where a.garden_id = garden.id and private.valid_stored_activity(a) is not true)
    or exists (select 1 from public.garden_records r
      where r.garden_id = garden.id and private.valid_stored_record(r) is not true)
    or exists (select 1 from public.garden_seedbed_events e join public.garden_activities a on a.id = e.activity_id
      where e.garden_id = garden.id and private.valid_stored_seedbed_event(e, a) is not true)
    or exists (select 1 from public.garden_work_photos w
      where w.garden_id = garden.id and private.work_takes_photo(garden.id, w.activity_id, w.record_id) is not true)
    or exists (select 1 from public.garden_notes o
      where o.garden_id = garden.id and (length(o.target_id) > 257 or length(o.bed_id) > 128)) then
    raise exception 'The file holds work Myco could not have written' using errcode = '23514';
  end if;
  -- Every writer refuses a date after today. A time may be a little ahead: the
  -- clock of the computer the file comes from is not this one's.
  if greatest(
      (select max(greatest(r.record_date, (r.plant_outcome->>'occurredOn')::date)) from public.garden_records r
        where r.garden_id = garden.id),
      (select max(a.completed_date) from public.garden_activities a where a.garden_id = garden.id),
      (select max(e.event_date) from public.garden_seedbed_events e where e.garden_id = garden.id),
      (select max(d.day) from public.garden_day_photos d where d.garden_id = garden.id),
      (select max(o.observed_on) from public.garden_notes o where o.garden_id = garden.id)) > today
    or greatest(
      (select max(greatest(d.created_at, d.updated_at, d.closed_at)) from public.garden_drafts d
        where d.garden_id = garden.id),
      (select max(greatest(r.recorded_at, r.updated_at, r.deleted_at)) from public.garden_records r
        where r.garden_id = garden.id),
      (select max(greatest(a.created_at, a.updated_at)) from public.garden_activities a where a.garden_id = garden.id),
      (select max(e.deleted_at) from public.garden_seedbed_events e where e.garden_id = garden.id),
      (select max(c.recorded_at) from public.garden_composter_readings c where c.garden_id = garden.id),
      (select max(o.created_at) from public.garden_notes o where o.garden_id = garden.id),
      (select max(m.created_at) from public.garden_care_marks m where m.garden_id = garden.id)) > now() + interval '1 day' then
    raise exception 'The file holds work dated after today' using errcode = 'P4522';
  end if;
  perform private.check_seedbed_balance(garden.id);
  return garden;
end;
$$;

grant execute on function public.export_garden(uuid), public.stage_import_photo(uuid, uuid),
  public.import_garden(uuid, text, jsonb) to authenticated;
