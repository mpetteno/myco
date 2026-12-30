-- Records: what the garden actually looked like, by date.
--
-- Each record stores the whole garden (its scene) as it was after something
-- happened: a layout was recorded, an activity was completed, plants were
-- harvested. The garden on a given day is the scene of the latest record up to
-- that day, by (record_date, record_order). A record is corrected or deleted in
-- place; the previous row is kept as a revision.
--
-- Its tables are in the garden_tables migration.

-- The scene is checked when it is written, its areas put in the order of the
-- drawing, which numbers them, and the bed's name kept for lists. A
-- deletion or a cleared draft reference leaves both alone, and a new name for a
-- bed changes the name alone, so a stricter check later cannot lock an older
-- record.
create function private.check_record_scene() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' or not private.only_bed_names_differ(new.scene, old.scene) then
    if not private.valid_scene(new.scene) or private.without_stages(new.scene) is distinct from new.scene then
      raise exception 'Check the garden layout' using errcode = '23514';
    end if;
    new.scene := private.areas_in_place(new.scene);
  end if;
  new.bed_name := (select b->>'name' from jsonb_array_elements(new.scene->'beds') b
    where b->>'id' = new.bed_id limit 1);
  return new;
end;
$$;
create trigger garden_records_valid_scene before insert or update of scene, bed_id on public.garden_records
for each row execute function private.check_record_scene();

-- Today in the caller's time zone, which every writer that works out "today"
-- is sent. No time zone, an unknown one, or one further from UTC than the 14
-- hours of any real zone is invalid input (22023): PostgreSQL also reads POSIX
-- offsets of up to a week, which would let a write be dated days ahead.
create function private.today_in(p_time_zone text) returns date
language plpgsql stable set search_path = '' as $$
declare
  local_now timestamp;
begin
  if p_time_zone is null then raise exception 'Send the time zone' using errcode = '22023'; end if;
  local_now := now() at time zone p_time_zone;
  if abs(extract(epoch from local_now - (now() at time zone 'UTC'))) > 14 * 3600 then
    raise exception 'Send a real time zone' using errcode = '22023';
  end if;
  return local_now::date;
end;
$$;

-- Every writer of a dated row refuses a date after today (P4522).
create function private.check_not_future(p_date date, p_time_zone text) returns void
language plpgsql stable set search_path = '' as $$
declare
  today date := private.today_in(p_time_zone);
begin
  if p_date > today then
    raise exception 'Choose today or an earlier date' using errcode = 'P4522';
  end if;
end;
$$;

-- The latest record up to a day, provided it is still the one the caller saw
-- (40001 otherwise). A garden with no record yet is seen at its own version,
-- because its empty scene follows the garden's size.
create function private.seen_record(
  garden public.gardens, p_seen_record_id uuid, p_seen_record_version bigint, p_until date
) returns public.garden_records
language plpgsql stable set search_path = '' as $$
declare
  latest public.garden_records := private.latest_record(garden.id, p_until);
begin
  if latest.id is distinct from p_seen_record_id
    or coalesce(latest.version, garden.version) is distinct from p_seen_record_version then
    raise exception 'The recorded garden changed; reload it' using errcode = '40001';
  end if;
  return latest;
end;
$$;

-- The scene to store for a new record. A layout record stores its document; a
-- bed record puts its bed into the garden recorded up to that date.
create function private.record_scene(p_garden_id uuid, p_date date, p_document jsonb, p_bed_id text) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  result jsonb;
begin
  if p_bed_id is null then return p_document; end if;
  result := private.scene_with_bed((private.latest_record(p_garden_id, p_date)).scene, p_document, p_bed_id);
  if not private.valid_scene(result) then
    raise exception 'Bed conflicts with the recorded garden on this date' using errcode = 'P4503';
  end if;
  return result;
end;
$$;

-- Whether a photo can be of this work of the garden: a completed activity, or a
-- record that still stands and that no activity shows as its own.
create function private.work_takes_photo(p_garden_id uuid, p_activity_id uuid, p_record_id uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.garden_activities a
      where a.id = p_activity_id and a.garden_id = p_garden_id and a.status = 'completed')
    or exists (select 1 from public.garden_records r
      where r.id = p_record_id and r.garden_id = p_garden_id and r.deleted_at is null
        and not exists (select 1 from public.garden_activities a where a.completion_record_id = r.id))
$$;

-- Keeps a photo as the work's, in this place: of an activity, or of a record
-- made without one. The caller has uploaded it.
create function private.add_work_photo(
  p_garden_id uuid, p_activity_id uuid, p_record_id uuid, p_photo_path text, p_photo_order bigint
) returns void
language plpgsql set search_path = '' as $$
begin
  perform private.attach_photo(p_photo_path, p_garden_id);
  insert into public.garden_work_photos(photo_path, garden_id, activity_id, record_id, photo_order)
  values (p_photo_path, p_garden_id, p_activity_id, p_record_id, p_photo_order);
end;
$$;

-- Keeps the photos sent with work as it is recorded, in their order; without any, nothing.
create function private.add_work_photos(
  p_garden_id uuid, p_activity_id uuid, p_record_id uuid, p_photo_paths text[]
) returns void
language sql set search_path = '' as $$
  select private.add_work_photo(p_garden_id, p_activity_id, p_record_id, photo.path, photo.n)
  from unnest(p_photo_paths) with ordinality as photo(path, n)
$$;

-- A draft as a record holds it: without the plants it takes out, and with the marks the
-- spent plants of `base`, the garden recorded until then, have in the areas whose crop and
-- rows the draft keeps.
create function private.settled_scene(document jsonb, base jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_set(document, '{beds}', coalesce((
    select jsonb_agg(case when bed ? 'areaPlan' then jsonb_set(bed, '{areaPlan,areas}', coalesce((
      select jsonb_agg(private.settled_area(area, (select was from jsonb_array_elements(
          private.bed_areas(private.scene_bed(base, bed->>'id'))) was where was->>'id' = area->>'id')) order by m)
      from jsonb_array_elements(bed#>'{areaPlan,areas}') with ordinality as a(area, m)), '[]')) else bed end order by n)
    from jsonb_array_elements(document->'beds') with ordinality as b(bed, n)), '[]'))
$$;

-- Records a draft as the state of the garden on a date, whole or for one bed.
create function public.record_garden_draft(
  p_garden_id uuid, p_draft_id uuid, p_draft_version bigint, p_record_id uuid, p_request_id uuid,
  p_date date, p_title text, p_notes text, p_bed_id text, p_time_zone text, p_photo_paths text[] default '{}'
) returns public.garden_records
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; existing public.garden_records; result public.garden_records;
  document jsonb; request_hash text; garden_was jsonb;
begin
  garden := private.lock_garden(p_garden_id);
  garden_was := private.recorded_scene(garden);
  if p_record_id is null or p_request_id is null or p_draft_version is null or p_draft_version < 1
    or p_date is null or p_date not between date '0001-01-01' and date '9999-12-31'
    or p_title is null or not private.valid_title(p_title) or not private.valid_notes(coalesce(p_notes, ''))
    or (p_bed_id is not null and not private.valid_id(p_bed_id)) then
    raise exception 'Check the recorded draft details' using errcode = '22023';
  end if;
  request_hash := private.request_hash(jsonb_build_array('record-draft', p_draft_id, p_draft_version, p_date,
    btrim(p_title), btrim(coalesce(p_notes, '')), p_bed_id, p_photo_paths));
  select * into existing from public.garden_records where id = p_record_id for update;
  if found then
    if existing.garden_id <> garden.id then raise exception 'Record unavailable' using errcode = '42501'; end if;
    if private.replayed(p_request_id, request_hash, existing.last_request_id, existing.last_request_actor,
      existing.last_request_hash) then return existing; end if;
    raise exception 'Record changed' using errcode = '40001';
  end if;
  perform private.check_not_future(p_date, p_time_zone);
  document := private.settled_scene(private.draft_scene(garden, p_draft_id, p_draft_version),
    (private.latest_record(garden.id, p_date)).scene);
  if p_bed_id is not null and private.scene_bed(document, p_bed_id) is null then
    raise exception 'Choose a bed in this draft' using errcode = '22023';
  end if;
  insert into public.garden_records(id, garden_id, record_date, title, notes, scene, actor_id, kind, bed_id,
    last_request_id, last_request_actor, last_request_hash, source_draft_id, source_draft_version)
  values (p_record_id, garden.id, p_date, btrim(p_title), btrim(coalesce(p_notes, '')),
    private.record_scene(garden.id, p_date, document, p_bed_id), (select auth.uid()),
    case when p_bed_id is null then 'layout' else 'bed' end, p_bed_id, p_request_id, (select auth.uid()), request_hash,
    p_draft_id, p_draft_version)
  returning * into result;
  perform private.add_work_photos(garden.id, null, result.id, p_photo_paths);
  -- Recorded as a whole, the draft is settled: no row of its planner is left to schedule.
  -- The record becomes the list's last request, so a late retry of an earlier save is
  -- not taken for a replay.
  if p_bed_id is null then
    update public.garden_draft_activities set activities = '[]', version = version + 1,
      last_request_id = p_request_id, last_request_actor = (select auth.uid()), last_request_hash = request_hash
    where draft_id = p_draft_id and activities <> '[]';
  end if;
  -- The other open drafts take what was recorded (see the later_drafts migration).
  perform private.follow_recorded(garden, garden_was, p_draft_id);
  return result;
end;
$$;

-- Adds a record from a full document, or corrects one. A correction keeps the
-- record's scope, and a bed record may change only its own bed.
create function public.save_garden_record(
  p_garden_id uuid, p_record_id uuid, p_record_version bigint, p_request_id uuid, p_record_date date,
  p_time_zone text, p_title text, p_notes text, p_document jsonb, p_kind text, p_bed_id text
) returns public.garden_records
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; existing public.garden_records; result public.garden_records; request_hash text;
  garden_was jsonb;
begin
  garden := private.lock_garden(p_garden_id);
  garden_was := private.recorded_scene(garden);
  if p_record_id is null or p_request_id is null or p_record_date is null
    or p_record_date not between date '0001-01-01' and date '9999-12-31'
    or p_title is null or not private.valid_title(p_title) or not private.valid_notes(coalesce(p_notes, ''))
    or not private.valid_scene(p_document)
    or p_kind is null or p_kind not in ('layout', 'bed')
    or (p_kind = 'layout' and p_bed_id is not null)
    or (p_kind = 'bed' and (p_bed_id is null or not private.valid_id(p_bed_id)
      or private.scene_bed(p_document, p_bed_id) is null)) then
    raise exception 'Check the record''s document, scope and details' using errcode = '22023';
  end if;
  perform private.check_not_future(p_record_date, p_time_zone);
  request_hash := private.request_hash(jsonb_build_array(
    p_record_date, btrim(p_title), btrim(coalesce(p_notes, '')), p_document, p_kind, p_bed_id));
  select * into existing from public.garden_records where id = p_record_id for update;
  if found then
    if existing.garden_id <> garden.id then raise exception 'Record is unavailable' using errcode = '42501'; end if;
    if existing.deleted_at is not null then raise exception 'Record is unavailable' using errcode = 'P0002'; end if;
    if private.replayed(p_request_id, request_hash, existing.last_request_id, existing.last_request_actor,
      existing.last_request_hash) then return existing; end if;
    if p_record_version is null or existing.version <> p_record_version then
      raise exception 'Record changed' using errcode = '40001';
    end if;
    if existing.kind <> p_kind or existing.bed_id is distinct from p_bed_id then
      raise exception 'Keep the original record scope' using errcode = '22023';
    end if;
    if p_kind = 'bed' and (
      p_document->'name' is distinct from existing.scene->'name'
      or p_document->'dimensions' is distinct from existing.scene->'dimensions'
      or coalesce(p_document->'composters', '[]') is distinct from coalesce(existing.scene->'composters', '[]')
      or (select coalesce(jsonb_agg(item order by item->>'id'), '[]'::jsonb)
            from jsonb_array_elements(p_document->'beds') item where item->>'id' <> p_bed_id)
        is distinct from
         (select coalesce(jsonb_agg(item order by item->>'id'), '[]'::jsonb)
            from jsonb_array_elements(existing.scene->'beds') item where item->>'id' <> p_bed_id)
    ) then raise exception 'A bed record can change only its own bed' using errcode = '22023'; end if;
    insert into public.garden_record_revisions(record_id, version, previous_record, corrected_by)
    values (existing.id, existing.version, to_jsonb(existing), (select auth.uid()));
    update public.garden_records set record_date = p_record_date, title = btrim(p_title),
      notes = btrim(coalesce(p_notes, '')), scene = p_document, version = version + 1,
      updated_at = now(),
      last_request_id = p_request_id, last_request_actor = (select auth.uid()), last_request_hash = request_hash
    where id = existing.id returning * into result;
  else
    if p_record_version is not null then raise exception 'Record is unavailable' using errcode = 'P0002'; end if;
    insert into public.garden_records(id, garden_id, record_date, title, notes, scene, actor_id, kind, bed_id,
      last_request_id, last_request_actor, last_request_hash)
    values (p_record_id, garden.id, p_record_date, btrim(p_title), btrim(coalesce(p_notes, '')),
      private.record_scene(garden.id, p_record_date, p_document, p_bed_id), (select auth.uid()), p_kind, p_bed_id,
      p_request_id, (select auth.uid()), request_hash)
    returning * into result;
  end if;
  -- The open drafts take the correction; the draft the record came from keeps its plan.
  perform private.follow_recorded(garden, garden_was, existing.source_draft_id, false);
  return result;
end;
$$;

-- Deletes a record and keeps a recovery copy; its photos go. A record that is gone, or that
-- someone deleted first, stays deleted: deleting it again succeeds quietly.
create function public.delete_garden_record(
  p_garden_id uuid, p_record_id uuid, p_record_version bigint, p_request_id uuid
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; existing public.garden_records; request_hash text; garden_was jsonb;
begin
  garden := private.lock_garden(p_garden_id);
  garden_was := private.recorded_scene(garden);
  if p_request_id is null or p_record_version is null or p_record_version < 1 then
    raise exception 'Check the deletion request' using errcode = '22023';
  end if;
  request_hash := private.request_hash(jsonb_build_array('delete', p_record_version));
  select * into existing from public.garden_records where id = p_record_id and garden_id = garden.id for update;
  -- Gone already, or deleted by someone else first: the deletion holds.
  if not found then return; end if;
  if private.replayed(p_request_id, request_hash, existing.last_request_id, existing.last_request_actor,
    existing.last_request_hash) then return; end if;
  if existing.deleted_at is not null then return; end if;
  if existing.version <> p_record_version then raise exception 'Record changed' using errcode = '40001'; end if;
  insert into public.garden_record_revisions(record_id, version, previous_record, corrected_by, action)
  values (existing.id, existing.version, to_jsonb(existing), (select auth.uid()), 'deletion');
  update public.garden_records set deleted_at = now(),
    version = version + 1, updated_at = now(),
    last_request_id = p_request_id, last_request_actor = (select auth.uid()), last_request_hash = request_hash
  where id = existing.id;
  delete from public.garden_work_photos where record_id = existing.id;
  -- The open drafts go back with the garden; the draft the record came from keeps its plan.
  perform private.follow_recorded(garden, garden_was, existing.source_draft_id);
end;
$$;

-- Records plants of a bed as picked, harvested, dead or at the end of their cycle. A harvest
-- frees their positions; the others leave the plants in place, a death and an end of cycle
-- with a mark on each (`spentPlantPositions`), until work from a draft takes them out. Only
-- living plants are picked or marked; a harvest also takes plants at the end of their cycle. `p_groups` is
-- [{ cropKey, weightGrams?, areas: [{ areaId, positions }] }], one entry per
-- crop: its weight is of all its plants, whatever area they stood in.
create function public.record_garden_plant_outcome(
  p_garden_id uuid, p_seen_record_id uuid, p_seen_record_version bigint, p_record_id uuid, p_occurred_on date,
  p_time_zone text, p_bed_id text, p_groups jsonb, p_outcome text, p_title text, p_notes text,
  p_photo_paths text[] default '{}'
) returns public.garden_records
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens;
  garden_was jsonb;
  latest public.garden_records;
  saved public.garden_records;
  request_hash text;
  today date;
  scene jsonb;
  bed jsonb;
  area jsonb;
  outcome jsonb;
  saved_groups jsonb := '[]';
  -- By area: the crop of each position that holds a plant, the marks of its spent plants, and
  -- the positions chosen.
  occupied jsonb := '{}';
  spent jsonb := '{}';
  selected jsonb := '{}';
  marks jsonb;
  entry jsonb;
  place jsonb;
  places jsonb;
  positions jsonb;
  crop_key text;
  plant jsonb;
  weight numeric;
  seen text[] := '{}';
  bed_index text;
  chosen_area text;
  area_index text;
begin
  garden := private.lock_garden(p_garden_id);
  garden_was := private.recorded_scene(garden);
  if p_record_id is null or p_seen_record_id is null or p_seen_record_version is null or p_time_zone is null
    or p_occurred_on is null or p_occurred_on < date '0001-01-01'
    or coalesce(p_outcome, '') not in ('picked', 'harvested', 'dead', 'finished')
    or not private.valid_title(coalesce(p_title, '')) or not private.valid_notes(coalesce(p_notes, ''))
    or jsonb_typeof(p_groups) is distinct from 'array' then
    raise exception 'Check the outcome details' using errcode = '22023';
  end if;
  if jsonb_array_length(p_groups) = 0 then
    raise exception 'Choose at least one crop' using errcode = '22023';
  end if;
  outcome := jsonb_build_object('layoutId', p_seen_record_id, 'layoutVersion', p_seen_record_version,
    'occurredOn', p_occurred_on, 'kind', p_outcome);
  request_hash := private.request_hash(jsonb_build_array('plant-outcome', outcome, p_bed_id, p_groups, btrim(p_title),
    btrim(coalesce(p_notes, '')), p_photo_paths));
  select * into saved from public.garden_records where id = p_record_id;
  if found then
    if saved.garden_id <> garden.id then raise exception 'Record unavailable' using errcode = '42501'; end if;
    if private.replayed(p_record_id, request_hash, saved.last_request_id, saved.last_request_actor,
      saved.last_request_hash) then return saved; end if;
    raise exception 'Record changed' using errcode = '40001';
  end if;

  -- The record is dated the day the plants were picked, lost or removed, so that work of
  -- the days after it can still be recorded. It builds on the garden the caller
  -- is looking at: when that was recorded later, it takes that day instead, and
  -- the outcome keeps its own.
  perform private.check_not_future(p_occurred_on, p_time_zone);
  today := private.today_in(p_time_zone);
  latest := private.seen_record(garden, p_seen_record_id, p_seen_record_version, today);
  scene := latest.scene;
  select value, (n - 1)::text into bed, bed_index
    from jsonb_array_elements(scene->'beds') with ordinality b(value, n) where value->>'id' = p_bed_id;

  for entry in select value from jsonb_array_elements(p_groups) loop
    crop_key := entry->>'cropKey';
    if jsonb_typeof(entry) is distinct from 'object' or jsonb_typeof(entry->'cropKey') is distinct from 'string'
      or crop_key = any(seen) or jsonb_typeof(entry->'areas') is distinct from 'array'
      or (entry - array['cropKey', 'areas', 'weightGrams']) <> '{}'::jsonb
      or coalesce(jsonb_typeof(entry->'weightGrams'), '') not in ('number', 'null') then
      raise exception 'Check the selected crops and weights' using errcode = '22023';
    end if;
    if jsonb_array_length(entry->'areas') = 0 then
      raise exception 'Choose occupied positions of the selected crop' using errcode = '22023';
    end if;
    weight := (entry->>'weightGrams')::numeric;
    if weight is not null and (p_outcome not in ('picked', 'harvested') or weight <> trunc(weight) or weight not between 1 and 1000000000) then
      raise exception 'Check the harvest weight' using errcode = '22023';
    end if;
    seen := array_append(seen, crop_key);
    plant := null;
    places := '[]';
    for place in select value from jsonb_array_elements(entry->'areas') loop
      chosen_area := place->>'areaId';
      positions := place->'positions';
      if jsonb_typeof(place) is distinct from 'object' or jsonb_typeof(place->'areaId') is distinct from 'string'
        or jsonb_typeof(positions) is distinct from 'array'
        or (place - array['areaId', 'positions']) <> '{}'::jsonb then
        raise exception 'Check the selected areas' using errcode = '22023';
      end if;
      area := null;
      select value into area from jsonb_array_elements(private.bed_areas(bed)) where value->>'id' = chosen_area;
      if area is null or area->>'kind' <> 'rows' then
        raise exception 'Choose a recorded row area' using errcode = '22023';
      end if;
      if not occupied ? chosen_area then
        occupied := occupied || jsonb_build_object(chosen_area, (
          select coalesce(jsonb_object_agg(s.position_id, s.crop_key), '{}') from private.transplant_positions(area) s
          where not area ? 'occupiedPlantPositions' or area->'occupiedPlantPositions' ? s.position_id));
        spent := spent || jsonb_build_object(chosen_area, coalesce(area->'spentPlantPositions', '{}'));
      end if;
      if jsonb_array_length(positions) not between 1 and private.max_plants_per_bed()
        or exists (select 1 from jsonb_array_elements(positions) p where jsonb_typeof(p) <> 'string')
        or (select count(distinct value) from jsonb_array_elements(positions)) <> jsonb_array_length(positions)
        or exists (select 1 from jsonb_array_elements_text(positions) p(id)
          where occupied->chosen_area->>p.id is distinct from crop_key or selected->chosen_area ? p.id) then
        raise exception 'Choose occupied positions of the selected crop' using errcode = '22023';
      end if;
      if exists (select 1 from jsonb_array_elements_text(positions) p(id)
        where case when p_outcome = 'harvested' then spent->chosen_area->>p.id = 'dead' else spent->chosen_area ? p.id end) then
        raise exception 'Choose plants that are still growing' using errcode = '22023';
      end if;
      if plant is null then
        select item->'crop' into plant from jsonb_array_elements(private.pattern_components(area)) item
          where private.seedbed_crop_key(item->'crop') = crop_key limit 1;
      end if;
      selected := selected || jsonb_build_object(chosen_area, coalesce(selected->chosen_area, '{}') || (
        select jsonb_object_agg(value, true) from jsonb_array_elements_text(positions)));
      places := places || jsonb_build_array(place || jsonb_build_object('count', jsonb_array_length(positions)));
    end loop;
    saved_groups := saved_groups || jsonb_build_array(entry || jsonb_build_object('areas', places, 'crop', plant,
      'count', (select sum((value->>'count')::integer) from jsonb_array_elements(places))));
  end loop;

  if p_outcome <> 'picked' then
    for chosen_area, area_index in select value->>'id', (n - 1)::text
      from jsonb_array_elements(private.bed_areas(bed)) with ordinality a(value, n) where selected ? (value->>'id') loop
      if p_outcome = 'harvested' then
        scene := jsonb_set(scene, array['beds', bed_index, 'areaPlan', 'areas', area_index, 'occupiedPlantPositions'], (
          select coalesce(jsonb_agg(value order by value), '[]') from jsonb_object_keys(occupied->chosen_area) as ids(value)
            where not (selected->chosen_area ? value)));
        marks := (spent->chosen_area) - array(select jsonb_object_keys(selected->chosen_area));
      else
        marks := (spent->chosen_area) || (
          select jsonb_object_agg(key, p_outcome) from jsonb_object_keys(selected->chosen_area) key);
      end if;
      scene := case when marks = '{}'::jsonb
        then scene #- array['beds', bed_index, 'areaPlan', 'areas', area_index, 'spentPlantPositions']
        else jsonb_set(scene, array['beds', bed_index, 'areaPlan', 'areas', area_index, 'spentPlantPositions'], marks) end;
    end loop;
  end if;
  insert into public.garden_records(id, garden_id, record_date, title, notes, scene, actor_id, kind, bed_id,
    last_request_id, last_request_actor, last_request_hash, plant_outcome)
  values (p_record_id, garden.id, greatest(p_occurred_on, latest.record_date), btrim(p_title),
    btrim(coalesce(p_notes, '')), scene, (select auth.uid()), 'bed', p_bed_id, p_record_id, (select auth.uid()), request_hash,
    outcome || jsonb_build_object('groups', saved_groups))
  returning * into saved;
  perform private.add_work_photos(garden.id, null, saved.id, p_photo_paths);
  -- The open drafts take the places a harvest freed (see the later_drafts migration).
  perform private.follow_recorded(garden, garden_was);
  return saved;
end;
$$;

-- Records how full a composter is today. The caller names the record and the
-- reading it saw, so two people do not overwrite each other, and the day it
-- saw them on: a page left open overnight reloads first.
create function public.record_garden_composter_reading(
  p_garden_id uuid, p_composter_id uuid, p_seen_record_id uuid, p_seen_record_version bigint,
  p_expected_reading_id uuid, p_request_id uuid, p_percent integer, p_day date, p_time_zone text
) returns public.garden_composter_readings
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens;
  layout public.garden_records;
  reading public.garden_composter_readings;
  actor uuid := (select auth.uid());
  request_hash text;
  today date;
begin
  garden := private.lock_garden(p_garden_id);
  if p_composter_id is null or p_seen_record_id is null or p_seen_record_version is null or p_request_id is null
    or p_percent is null or p_percent not in (0,20,40,60,80,100) or p_time_zone is null then
    raise exception 'Check the composter and fill level' using errcode='22023';
  end if;
  request_hash := private.request_hash(jsonb_build_array('reading', p_composter_id, p_seen_record_id,
    p_seen_record_version, p_expected_reading_id, p_percent, p_day));
  select * into reading from public.garden_composter_readings where id=p_request_id;
  if reading.garden_id <> garden.id then raise exception 'Reading unavailable' using errcode='42501'; end if;
  if private.replayed(p_request_id, request_hash, reading.id, reading.actor_id, reading.request_hash) then
    return reading;
  end if;
  today := private.today_in(p_time_zone);
  if today is distinct from p_day then
    raise exception 'Open the current garden before recording a fill level' using errcode='40001';
  end if;
  layout := private.seen_record(garden, p_seen_record_id, p_seen_record_version, today);
  -- The record is the one the user saw, so a composter missing from it is a bad request.
  if not exists(select 1 from jsonb_array_elements(layout.scene->'composters') bin where bin->>'id'=p_composter_id::text) then
    raise exception 'Choose a composter in the recorded garden' using errcode='22023';
  end if;
  select * into reading from public.garden_composter_readings
    where garden_id=garden.id and composter_id=p_composter_id order by reading_order desc limit 1;
  if reading.id is distinct from p_expected_reading_id then
    raise exception 'Fill level changed; refresh the composter' using errcode='40001';
  end if;
  if p_percent is not distinct from reading.percent then
    raise exception 'Choose a different fill level' using errcode='22023';
  end if;
  insert into public.garden_composter_readings(id,garden_id,composter_id,percent,actor_id,request_hash)
    values(p_request_id,garden.id,p_composter_id,p_percent,actor,request_hash) returning * into reading;
  return reading;
end;
$$;

grant execute on function
  public.record_garden_draft(uuid, uuid, bigint, uuid, uuid, date, text, text, text, text, text[]),
  public.save_garden_record(uuid, uuid, bigint, uuid, date, text, text, text, jsonb, text, text),
  public.delete_garden_record(uuid, uuid, bigint, uuid),
  public.record_garden_plant_outcome(uuid, uuid, bigint, uuid, date, text, text, jsonb, text, text, text, text[]),
  public.record_garden_composter_reading(uuid, uuid, uuid, bigint, uuid, uuid, integer, date, text)
to authenticated;
