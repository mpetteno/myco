-- Records: what the garden actually looked like, by date.
--
-- Each record stores the whole garden (its scene) as it was after something
-- happened: a layout was recorded, an activity was completed, plants were
-- harvested, a composter was moved. The garden on a given day is the scene of
-- the latest record up to that day, by (record_date, record_order). A record is
-- corrected or deleted in place; the previous row is kept as a revision.
--
-- Its tables are in the garden_tables migration.

-- The scene is checked when it is written, and the bed's name kept for lists. A
-- deletion or a cleared draft reference leaves both alone, so a stricter check
-- later cannot lock an older record.
create function private.check_record_scene() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not private.valid_scene(new.scene) then
    raise exception 'Check the garden layout' using errcode = '23514';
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

-- The latest record of a garden up to a day, or up to now.
create function private.latest_record(p_garden_id uuid, p_until date default null) returns public.garden_records
language sql stable set search_path = '' as $$
  select r from public.garden_records r
  where r.garden_id = p_garden_id and r.deleted_at is null and (p_until is null or r.record_date <= p_until)
  order by r.record_date desc, r.record_order desc limit 1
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

-- Records a draft as the state of the garden on a date, whole or for one bed.
-- Composters are kept as recorded: a draft does not move them.
create function public.record_garden_draft(
  p_garden_id uuid, p_draft_id uuid, p_draft_version bigint, p_record_id uuid, p_request_id uuid,
  p_date date, p_title text, p_notes text, p_bed_id text, p_time_zone text
) returns public.garden_records
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; existing public.garden_records; result public.garden_records;
  document jsonb; recorded_bins jsonb; request_hash text;
begin
  garden := private.lock_garden(p_garden_id);
  if p_record_id is null or p_request_id is null or p_draft_version is null or p_draft_version < 1
    or p_date is null or p_date not between date '0001-01-01' and date '9999-12-31'
    or p_title is null or not private.valid_title(p_title) or not private.valid_notes(coalesce(p_notes, ''))
    or (p_bed_id is not null and not private.valid_id(p_bed_id)) then
    raise exception 'Check the recorded draft details' using errcode = '22023';
  end if;
  request_hash := private.request_hash(jsonb_build_array('record-draft', p_draft_id, p_draft_version, p_date,
    btrim(p_title), btrim(coalesce(p_notes, '')), p_bed_id));
  select * into existing from public.garden_records where id = p_record_id for update;
  if found then
    if existing.garden_id <> garden.id then raise exception 'Record unavailable' using errcode = '42501'; end if;
    if private.replayed(p_request_id, request_hash, existing.last_request_id, existing.last_request_actor,
      existing.last_request_hash) then return existing; end if;
    raise exception 'Record changed' using errcode = '40001';
  end if;
  perform private.check_not_future(p_date, p_time_zone);
  document := private.draft_scene(garden, p_draft_id, p_draft_version);
  recorded_bins := (private.latest_record(garden.id, p_date)).scene->'composters';
  if recorded_bins is not null then
    document := document || jsonb_build_object('composters', recorded_bins);
  end if;
  if not private.valid_scene(document) then
    raise exception 'The draft conflicts with the recorded composters'
      using errcode = 'P4511', detail = private.composter_in_the_way(document);
  end if;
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
  -- Recorded as a whole, the draft is settled: no row of its planner is left to schedule.
  -- The record becomes the list's last request, so a late retry of an earlier save is
  -- not taken for a replay.
  if p_bed_id is null then
    update public.garden_draft_activities set activities = '[]', version = version + 1,
      last_request_id = p_request_id, last_request_actor = (select auth.uid()), last_request_hash = request_hash
    where draft_id = p_draft_id and activities <> '[]';
  end if;
  return result;
end;
$$;

-- Adds a record from a full document, or corrects one. A correction keeps the
-- record's scope, and a bed record may change only its own bed. A record of a
-- composter says again what happened to it when a correction changes the
-- composters, until someone gives it other words: `p_words_by_app` says that a
-- new title and notes are the app's own, for the calendar feed.
create function public.save_garden_record(
  p_garden_id uuid, p_record_id uuid, p_record_version bigint, p_request_id uuid, p_record_date date,
  p_time_zone text, p_title text, p_notes text, p_document jsonb, p_kind text, p_bed_id text,
  p_words_by_app boolean default false
) returns public.garden_records
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; existing public.garden_records; result public.garden_records; request_hash text;
  bins_before jsonb; bins jsonb;
begin
  garden := private.lock_garden(p_garden_id);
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
    result := existing;
    if existing.composter_change is not null and not existing.composter_change ? 'reworded' then
      bins := coalesce(p_document->'composters', '[]');
      -- The app words a composter's change for each reader until someone writes other words.
      if not coalesce(p_words_by_app, false)
        and (existing.title <> btrim(p_title) or existing.notes <> btrim(coalesce(p_notes, ''))) then
        result.composter_change := existing.composter_change || '{"reworded": true}';
      elsif bins is distinct from coalesce(existing.scene->'composters', '[]') then
        select coalesce(r.scene->'composters', '[]') into bins_before from public.garden_records r
          where r.garden_id = garden.id and r.deleted_at is null
            and (r.record_date, r.record_order) < (p_record_date, existing.record_order)
          order by r.record_date desc, r.record_order desc limit 1;
        bins_before := coalesce(bins_before, '[]');
        -- With no composter changed any more, or several, the record is one of the garden's layout.
        result.composter_change := coalesce(private.composter_change(bins_before, bins), '{"kind": "layout"}');
        result.layout_only := result.composter_change->>'kind' = 'moved' or (bins @> bins_before and bins_before @> bins);
      end if;
    end if;
    update public.garden_records set record_date = p_record_date, title = btrim(p_title),
      notes = btrim(coalesce(p_notes, '')), scene = p_document, version = version + 1,
      composter_change = result.composter_change, layout_only = result.layout_only,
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
  return result;
end;
$$;

-- Deletes a record and keeps a recovery copy. A record that is gone, or that
-- someone deleted first, stays deleted: deleting it again succeeds quietly.
create function public.delete_garden_record(
  p_garden_id uuid, p_record_id uuid, p_record_version bigint, p_request_id uuid
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; existing public.garden_records; request_hash text;
begin
  garden := private.lock_garden(p_garden_id);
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
end;
$$;

-- Records plants of one rows area as picked, harvested or dead. Picking leaves
-- the plants in place; the other outcomes free their positions. `p_groups` is
-- [{ cropKey, positions, weightGrams? }], one entry per crop.
create function public.record_garden_plant_outcome(
  p_garden_id uuid, p_seen_record_id uuid, p_seen_record_version bigint, p_record_id uuid, p_occurred_on date,
  p_time_zone text, p_bed_id text, p_area_id text, p_groups jsonb, p_outcome text, p_title text, p_notes text
) returns public.garden_records
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens;
  latest public.garden_records;
  saved public.garden_records;
  request_hash text;
  today date;
  scene jsonb;
  bed jsonb;
  area jsonb;
  slots jsonb;
  occupied jsonb;
  remaining jsonb;
  outcome jsonb;
  saved_groups jsonb := '[]';
  selected_positions jsonb := '{}';
  entry jsonb;
  positions jsonb;
  crop_key text;
  plant jsonb;
  weight numeric;
  seen text[] := '{}';
  bed_index text;
  area_index text;
begin
  garden := private.lock_garden(p_garden_id);
  if p_record_id is null or p_seen_record_id is null or p_seen_record_version is null or p_time_zone is null
    or p_occurred_on is null or p_occurred_on < date '0001-01-01'
    or coalesce(p_outcome, '') not in ('picked', 'harvested', 'dead')
    or not private.valid_title(coalesce(p_title, '')) or not private.valid_notes(coalesce(p_notes, ''))
    or jsonb_typeof(p_groups) is distinct from 'array' then
    raise exception 'Check the outcome details' using errcode = '22023';
  end if;
  if jsonb_array_length(p_groups) not between 1 and 8 then
    raise exception 'Choose at least one crop' using errcode = '22023';
  end if;
  outcome := jsonb_build_object('layoutId', p_seen_record_id, 'layoutVersion', p_seen_record_version, 'areaId', p_area_id,
    'occurredOn', p_occurred_on, 'kind', p_outcome);
  request_hash := private.request_hash(jsonb_build_array('plant-outcome', outcome, p_bed_id, p_groups, btrim(p_title),
    btrim(coalesce(p_notes, ''))));
  select * into saved from public.garden_records where id = p_record_id;
  if found then
    if saved.garden_id <> garden.id then raise exception 'Record unavailable' using errcode = '42501'; end if;
    if private.replayed(p_record_id, request_hash, saved.last_request_id, saved.last_request_actor,
      saved.last_request_hash) then return saved; end if;
    raise exception 'Record changed' using errcode = '40001';
  end if;

  -- The record is dated the day the plants were picked or lost, so that work of
  -- the days after it can still be recorded. It builds on the garden the caller
  -- is looking at: when that was recorded later, it takes that day instead, and
  -- the outcome keeps its own.
  perform private.check_not_future(p_occurred_on, p_time_zone);
  today := private.today_in(p_time_zone);
  latest := private.seen_record(garden, p_seen_record_id, p_seen_record_version, today);
  scene := latest.scene;
  select value, (n - 1)::text into bed, bed_index
    from jsonb_array_elements(scene->'beds') with ordinality b(value, n) where value->>'id' = p_bed_id;
  select value, (n - 1)::text into area, area_index
    from jsonb_array_elements(private.bed_areas(bed)) with ordinality a(value, n) where value->>'id' = p_area_id;
  if area is null or area->>'kind' <> 'rows' then
    raise exception 'Choose a recorded row area' using errcode = '22023';
  end if;
  select jsonb_object_agg(position_id, s.crop_key) into slots from private.transplant_positions(area) s;
  if slots is null then raise exception 'Choose a recorded crop' using errcode = '22023'; end if;

  select coalesce(jsonb_object_agg(id, key), '{}') into occupied from jsonb_each_text(slots) as slot(id, key)
    where not area ? 'occupiedPlantPositions' or area->'occupiedPlantPositions' ? id;
  for entry in select value from jsonb_array_elements(p_groups) loop
    crop_key := entry->>'cropKey';
    positions := entry->'positions';
    if jsonb_typeof(entry) is distinct from 'object' or jsonb_typeof(entry->'cropKey') is distinct from 'string'
      or crop_key = any(seen) or jsonb_typeof(positions) is distinct from 'array'
      or (entry - array['cropKey', 'positions', 'weightGrams']) <> '{}'::jsonb
      or coalesce(jsonb_typeof(entry->'weightGrams'), '') not in ('number', 'null') then
      raise exception 'Check the selected crops and weights' using errcode = '22023';
    end if;
    if jsonb_array_length(positions) not between 1 and 20000
      or exists (select 1 from jsonb_array_elements(positions) p where jsonb_typeof(p) <> 'string')
      or (select count(distinct value) from jsonb_array_elements(positions)) <> jsonb_array_length(positions)
      or exists (select 1 from jsonb_array_elements_text(positions) p(id) where occupied->>p.id is distinct from crop_key) then
      raise exception 'Choose occupied positions of the selected crop' using errcode = '22023';
    end if;
    weight := (entry->>'weightGrams')::numeric;
    if weight is not null and (p_outcome = 'dead' or weight <> trunc(weight) or weight not between 1 and 1000000000) then
      raise exception 'Check the harvest weight' using errcode = '22023';
    end if;
    select item->'crop' into plant from jsonb_array_elements(private.pattern_components(area)) item
      where private.seedbed_crop_key(item->'crop') = crop_key limit 1;
    if plant is null then raise exception 'Choose a recorded crop' using errcode = '22023'; end if;
    seen := array_append(seen, crop_key);
    select selected_positions || jsonb_object_agg(value, true) into selected_positions
      from jsonb_array_elements_text(positions);
    saved_groups := saved_groups || jsonb_build_array(
      entry || jsonb_build_object('crop', plant, 'count', jsonb_array_length(positions)));
  end loop;

  if p_outcome <> 'picked' then
    select coalesce(jsonb_agg(value order by value), '[]') into remaining from jsonb_object_keys(occupied) as ids(value)
      where not (selected_positions ? value);
    scene := jsonb_set(scene, array['beds', bed_index, 'areaPlan', 'areas', area_index, 'occupiedPlantPositions'], remaining);
  end if;
  insert into public.garden_records(id, garden_id, record_date, title, notes, scene, actor_id, kind, bed_id,
    last_request_id, last_request_actor, last_request_hash, plant_outcome)
  values (p_record_id, garden.id, greatest(p_occurred_on, latest.record_date), btrim(p_title),
    btrim(coalesce(p_notes, '')), scene, (select auth.uid()), 'bed', p_bed_id, p_record_id, (select auth.uid()), request_hash,
    outcome || jsonb_build_object('groups', saved_groups))
  returning * into saved;
  return saved;
end;
$$;

-- What happened to the one composter that differs between two lists: it was
-- added, removed, moved (only its place differs) or edited, with its name and
-- sizes and, when edited, those before. Null when none or several differ.
create function private.composter_change(p_before jsonb, p_after jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  before jsonb;
  after jsonb;
  differing integer;
begin
  select count(*), nullif(jsonb_agg(b.value)->0, 'null'), nullif(jsonb_agg(a.value)->0, 'null') into differing, before, after
    from jsonb_array_elements(p_before) b
    full join jsonb_array_elements(p_after) a on a.value->>'id' = b.value->>'id'
    where a.value is distinct from b.value;
  if differing <> 1 then return null; end if;
  before := before - 'id' - 'xCm' - 'yCm';
  after := after - 'id' - 'xCm' - 'yCm';
  if before is null then
    return jsonb_build_object('kind', 'added', 'composter', after);
  end if;
  if after is null then
    return jsonb_build_object('kind', 'removed', 'composter', before);
  end if;
  if before = after then return jsonb_build_object('kind', 'moved', 'composter', after); end if;
  return jsonb_build_object('kind', 'edited', 'composter', after, 'previous', before);
end;
$$;

-- Records a change to one of the garden's composters today, on top of the
-- record the caller saw: added, removed, renamed, resized or moved. The title
-- and the notes are the words of who made it, for the calendar feed.
create function public.save_garden_composters(
  p_garden_id uuid, p_seen_record_id uuid, p_seen_record_version bigint, p_record_id uuid, p_time_zone text,
  p_title text, p_composters jsonb, p_notes text default ''
) returns public.garden_records
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens;
  latest public.garden_records;
  saved public.garden_records;
  request_hash text;
  today date;
  scene jsonb;
  change jsonb;
begin
  garden := private.lock_garden(p_garden_id);
  if p_record_id is null or p_time_zone is null
    or p_title is null or not private.valid_title(p_title) or not private.valid_notes(coalesce(p_notes, ''))
    or jsonb_typeof(p_composters) is distinct from 'array' then
    raise exception 'Check the composter change' using errcode = '22023';
  end if;
  request_hash := private.request_hash(jsonb_build_array('composters', p_seen_record_id, p_seen_record_version,
    btrim(p_title), btrim(coalesce(p_notes, '')), p_composters));
  select * into saved from public.garden_records where id = p_record_id;
  if found then
    if saved.garden_id <> garden.id then raise exception 'Record unavailable' using errcode = '42501'; end if;
    if private.replayed(p_record_id, request_hash, saved.last_request_id, saved.last_request_actor,
      saved.last_request_hash) then return saved; end if;
    raise exception 'Record changed' using errcode = '40001';
  end if;

  today := private.today_in(p_time_zone);
  latest := private.seen_record(garden, p_seen_record_id, p_seen_record_version, today);
  scene := coalesce(latest.scene, private.empty_scene(garden)) || jsonb_build_object('composters', p_composters);
  if not private.valid_scene(scene) then
    raise exception 'Check the composter change' using errcode = '22023';
  end if;
  change := private.composter_change(coalesce(latest.scene->'composters', '[]'), p_composters);
  if change is null then
    raise exception 'Change one composter at a time' using errcode = '22023';
  end if;
  insert into public.garden_records(id, garden_id, record_date, title, notes, scene, actor_id, last_request_id,
    last_request_actor, last_request_hash, layout_only, composter_change)
  values (p_record_id, garden.id, today, btrim(p_title), btrim(coalesce(p_notes, '')), scene, (select auth.uid()),
    p_record_id, (select auth.uid()), request_hash,
    -- A move changes nothing but the position.
    change->>'kind' = 'moved', change)
  returning * into saved;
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
  public.record_garden_draft(uuid, uuid, bigint, uuid, uuid, date, text, text, text, text),
  public.save_garden_record(uuid, uuid, bigint, uuid, date, text, text, text, jsonb, text, text, boolean),
  public.delete_garden_record(uuid, uuid, bigint, uuid),
  public.record_garden_plant_outcome(uuid, uuid, bigint, uuid, date, text, text, text, jsonb, text, text, text),
  public.save_garden_composters(uuid, uuid, bigint, uuid, text, text, jsonb, text),
  public.record_garden_composter_reading(uuid, uuid, uuid, bigint, uuid, uuid, integer, date, text)
to authenticated;
