-- Records: what the garden actually looked like, by date.
--
-- Each record stores the whole garden (its scene) as it was after something
-- happened: a layout was recorded, an activity was completed, plants were
-- harvested, a composter was moved. The garden on a given day is the scene of
-- the latest record up to that day, by (record_date, record_order). A record is
-- corrected or deleted in place; the previous row is kept as a revision.

create table public.garden_records (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  record_order bigint generated always as identity unique,
  record_date date not null check (record_date between date '0001-01-01' and date '9999-12-31'),
  -- 'bed' records concern one bed, named by bed_id; the scene is still the whole garden.
  kind text not null default 'layout' check (kind in ('layout', 'bed')),
  bed_id text,
  -- The bed's name in the scene, set by the scene trigger, for lists.
  bed_name text,
  title text not null check (length(btrim(title)) between 1 and 120),
  notes text not null default '' check (length(notes) <= 2000),
  scene jsonb not null,
  -- True when only positions changed: layouts show the record, activity lists skip it.
  layout_only boolean not null default false,
  -- Plants picked, harvested or lost, when the record is an outcome.
  plant_outcome jsonb,
  -- The planned date of the activity this record completes; null for any other record.
  activity_planned_date date,
  source_draft_id uuid references public.garden_drafts(id) on delete set null,
  source_draft_version bigint check (source_draft_version > 0),
  version bigint not null default 1 check (version > 0),
  actor_id uuid references auth.users(id) on delete set null,
  recorded_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  last_request_id uuid,
  last_request_actor uuid references auth.users(id) on delete set null,
  last_request_hash text,
  constraint garden_records_scope check ((kind = 'layout') = (bed_id is null))
);
create index garden_records_timeline_idx on public.garden_records(garden_id, record_date, record_order);
create index garden_records_order_idx on public.garden_records(garden_id, record_order);
-- For the foreign key, and for the checks of whether a draft version was recorded.
create index garden_records_source_draft_idx on public.garden_records(source_draft_id)
  where source_draft_id is not null;

-- The recovery log: the row a correction or deletion replaced, kept for a
-- restore by hand. Written only by those two functions and read by nobody in
-- the app: row security is on with no policy and members have no grant. The
-- copies go with their record, and the record with its garden.
create table public.garden_record_revisions (
  record_id uuid not null references public.garden_records(id) on delete cascade,
  version bigint not null check (version > 0),
  previous_record jsonb not null,
  action text not null default 'correction' check (action in ('correction', 'deletion')),
  corrected_at timestamptz not null default now(),
  corrected_by uuid references auth.users(id) on delete set null,
  primary key (record_id, version)
);

-- Fill level of a composter over time. Composters themselves are part of the scene.
create table public.garden_composter_readings (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  composter_id uuid not null,
  reading_order bigint generated always as identity,
  percent smallint not null check (percent in (0, 20, 40, 60, 80, 100)),
  recorded_at timestamptz not null default now(),
  -- Who recorded the reading; its id is the request that did, with this fingerprint.
  actor_id uuid references auth.users(id) on delete set null,
  request_hash text not null
);
create index garden_composter_readings_lookup_idx
  on public.garden_composter_readings(garden_id, composter_id, reading_order desc);

alter table public.garden_records enable row level security;
alter table public.garden_record_revisions enable row level security;
alter table public.garden_composter_readings enable row level security;
create policy garden_records_read on public.garden_records for select to authenticated
  using (garden_id = any (array(select private.my_garden_ids())));
create policy garden_composter_readings_read on public.garden_composter_readings for select to authenticated
  using (garden_id = any (array(select private.my_garden_ids())));
grant select on public.garden_records to authenticated;
grant select (id, garden_id, composter_id, reading_order, percent, recorded_at)
  on public.garden_composter_readings to authenticated;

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

-- Records for lists: no scene, the bed's name, and outcomes without positions.
create view public.garden_record_summaries with (security_invoker = true) as
select r.id, r.garden_id, r.record_order, r.record_date, r.kind, r.bed_id,
  r.bed_name,
  r.title, r.notes, r.layout_only, r.activity_planned_date, r.version, r.actor_id, r.recorded_at, r.updated_at, r.deleted_at,
  (r.plant_outcome - array['groups', 'layoutId', 'layoutVersion']) || jsonb_build_object('groups', (
    select jsonb_agg(g - array['positions', 'cropKey'] order by n)
    from jsonb_array_elements(r.plant_outcome->'groups') with ordinality as groups(g, n))) as plant_outcome
from public.garden_records r;
grant select on public.garden_record_summaries to authenticated;

-- Today in the caller's time zone, which every writer that works out "today"
-- is sent. No time zone, or an unknown one, is invalid input (22023).
create function private.today_in(p_time_zone text) returns date
language plpgsql stable set search_path = '' as $$
begin
  if p_time_zone is null then raise exception 'Send the time zone' using errcode = '22023'; end if;
  return (now() at time zone p_time_zone)::date;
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
    or p_title is null or length(btrim(p_title)) not between 1 and 120 or length(coalesce(p_notes, '')) > 2000
    or (p_bed_id is not null and length(btrim(p_bed_id)) not between 1 and 128) then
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
    raise exception 'The draft conflicts with the recorded composters' using errcode = 'P4511';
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
  if p_bed_id is null then
    update public.garden_draft_activities set activities = '[]', version = version + 1
    where draft_id = p_draft_id and activities <> '[]';
  end if;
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
begin
  garden := private.lock_garden(p_garden_id);
  if p_record_id is null or p_request_id is null or p_record_date is null
    or p_record_date not between date '0001-01-01' and date '9999-12-31'
    or p_title is null or length(btrim(p_title)) not between 1 and 120 or length(coalesce(p_notes, '')) > 2000
    or not private.valid_scene(p_document)
    or p_kind is null or p_kind not in ('layout', 'bed')
    or (p_kind = 'layout' and p_bed_id is not null)
    or (p_kind = 'bed' and (p_bed_id is null or length(btrim(p_bed_id)) not between 1 and 128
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
    or length(coalesce(btrim(p_title), '')) not between 1 and 120 or length(coalesce(p_notes, '')) > 2000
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
  select * into saved from public.garden_records where id = p_record_id and garden_id = garden.id;
  if found then
    if private.replayed(p_record_id, request_hash, saved.last_request_id, saved.last_request_actor,
      saved.last_request_hash) then return saved; end if;
    raise exception 'Record changed' using errcode = '40001';
  end if;

  -- The record is dated today, on top of the garden the caller is looking at;
  -- the day the plants were picked or lost is kept in the outcome.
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
    select item->'crop' into plant from jsonb_array_elements(private.pattern_entries(area)) item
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
  values (p_record_id, garden.id, today, btrim(p_title), btrim(coalesce(p_notes, '')), scene, (select auth.uid()),
    'bed', p_bed_id, p_record_id, (select auth.uid()), request_hash,
    outcome || jsonb_build_object('groups', saved_groups))
  returning * into saved;
  return saved;
end;
$$;

-- Records the garden's composters today, on top of the record the caller saw:
-- added, removed, renamed, resized or moved.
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
begin
  garden := private.lock_garden(p_garden_id);
  if p_record_id is null or p_time_zone is null
    or p_title is null or length(btrim(p_title)) not between 1 and 120 or length(coalesce(p_notes, '')) > 2000
    or jsonb_typeof(p_composters) is distinct from 'array' then
    raise exception 'Check the composter change' using errcode = '22023';
  end if;
  request_hash := private.request_hash(jsonb_build_array('composters', p_seen_record_id, p_seen_record_version,
    btrim(p_title), btrim(coalesce(p_notes, '')), p_composters));
  select * into saved from public.garden_records where id = p_record_id and garden_id = garden.id;
  if found then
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
  insert into public.garden_records(id, garden_id, record_date, title, notes, scene, actor_id, last_request_id,
    last_request_actor, last_request_hash, layout_only)
  values (p_record_id, garden.id, today, btrim(p_title), btrim(coalesce(p_notes, '')), scene, (select auth.uid()),
    p_record_id, (select auth.uid()), request_hash,
    -- A move changes nothing but positions.
    (select jsonb_agg(bin - 'xCm' - 'yCm' order by bin->>'id')
       from jsonb_array_elements(coalesce(latest.scene->'composters', '[]'::jsonb)) bin)
    is not distinct from
    (select jsonb_agg(bin - 'xCm' - 'yCm' order by bin->>'id') from jsonb_array_elements(p_composters) bin))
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
  select * into reading from public.garden_composter_readings where id=p_request_id and garden_id=garden.id;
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
  public.save_garden_record(uuid, uuid, bigint, uuid, date, text, text, text, jsonb, text, text),
  public.delete_garden_record(uuid, uuid, bigint, uuid),
  public.record_garden_plant_outcome(uuid, uuid, bigint, uuid, date, text, text, text, jsonb, text, text, text),
  public.save_garden_composters(uuid, uuid, bigint, uuid, text, text, jsonb, text),
  public.record_garden_composter_reading(uuid, uuid, uuid, bigint, uuid, uuid, integer, date, text)
to authenticated;
