-- Garden tables: what a garden holds beyond its name and members. Each table is
-- checked here or by the layout_document migration, and written only by the
-- functions of the migrations that follow. Where members may read a table, a
-- policy here says so.

-- ---------------------------------------------------------------------------
-- Drafts
-- ---------------------------------------------------------------------------
-- Named plans of a garden: the garden someone wants to reach, as one layout
-- document.

create table public.garden_drafts (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  title private.title_text not null,
  document jsonb not null,
  -- Counts saves of the title and document; activities remember the version they were scheduled from.
  version bigint not null default 1 check (version > 0),
  -- The areas changed in an earlier draft that found no room here, since the last save:
  -- { draftId, title, bedId, area } each (see the later_drafts migration).
  missed_areas jsonb not null default '[]' check (jsonb_typeof(missed_areas) = 'array'),
  closed_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_request_id uuid not null,
  last_request_actor uuid references auth.users(id) on delete set null,
  last_request_hash text not null
);
create index garden_drafts_garden_idx on public.garden_drafts(garden_id, created_at, id);

alter table public.garden_drafts enable row level security;
create policy garden_drafts_read on public.garden_drafts for select to authenticated
  using (garden_id = any (array(select private.my_garden_ids())));
grant select on public.garden_drafts to authenticated;

-- ---------------------------------------------------------------------------
-- Planner rows
-- ---------------------------------------------------------------------------

-- Whether a value is a calendar day written YYYY-MM-DD, from year 1.
create function private.valid_day(p_value jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare day text := p_value #>> '{}'; year integer; month integer;
begin
  if jsonb_typeof(p_value) is distinct from 'string' or day !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return false; end if;
  year := substr(day, 1, 4)::integer;
  month := substr(day, 6, 2)::integer;
  return year >= 1 and month between 1 and 12 and substr(day, 9, 2)::integer
    between 1 and extract(day from make_date(year, month, 1) + interval '1 month - 1 day');
end; $$;

-- Whether a value is absent, or text of at most `p_max` characters.
create function private.optional_text(p_row jsonb, p_key text, p_max integer) returns boolean
language sql immutable set search_path = '' as $$
  select not p_row ? p_key or (jsonb_typeof(p_row->p_key) = 'string' and length(p_row->>p_key) <= p_max)
$$;

-- The planner's rows of a draft before they are scheduled, as the planner
-- keeps them: at most 500 rows and 5 MB, with the schedule's types and field
-- limits (`schedule_activities`). Unlike a scheduled row, the date and title
-- may still be empty, and a transplant may have no positions yet. A row
-- answering a proposal names it by `activityKey`, the proposal written out,
-- which only the size of the list bounds.
create function private.valid_draft_activities(p_activities jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  item jsonb; batch jsonb; line jsonb; source jsonb; manure jsonb; cut jsonb; kind text; ids text[] := '{}';
begin
  if jsonb_typeof(p_activities) is distinct from 'array' or jsonb_array_length(p_activities) > 500
    or octet_length(p_activities::text) > 5000000 then return false; end if;
  for item in select value from jsonb_array_elements(p_activities) loop
    kind := item->>'activityType';
    if jsonb_typeof(item) is distinct from 'object'
      or item - array['id', 'activityType', 'activityKey', 'bedId', 'areaId', 'plannedDate', 'title', 'notes',
        'workRecap', 'workItems', 'transplantCropKey', 'transplantBatch', 'sowingBatchId', 'sowingLines',
        'greenManureDraft', 'greenManureCut', 'amendments', 'removedWork'] <> '{}'::jsonb
      or jsonb_typeof(item->'id') is distinct from 'string' or not private.valid_id(item->>'id')
      or item->>'id' = any(ids)
      or kind is null or kind not in ('layout', 'composter', 'planting', 'mulch', 'care', 'harvest', 'other', 'seedbed_sowing',
        'transplant')
      or jsonb_typeof(item->'bedId') is distinct from 'string' or length(item->>'bedId') > 128
      or not private.optional_text(item, 'areaId', 128)
      or jsonb_typeof(item->'plannedDate') is distinct from 'string'
      or (item->>'plannedDate' <> '' and not private.valid_day(item->'plannedDate'))
      or jsonb_typeof(item->'title') is distinct from 'string' or length(btrim(item->>'title')) > 120
      or jsonb_typeof(item->'notes') is distinct from 'string' or not private.valid_notes(item->>'notes')
      or not private.optional_text(item, 'workRecap', 4000)
      or (item ? 'workItems' and not private.valid_work_items(item->'workItems'))
      or (item ? 'activityKey' and (jsonb_typeof(item->'activityKey') is distinct from 'string' or item->>'activityKey' = ''))
      or (item ? 'transplantCropKey' and (kind <> 'transplant' or jsonb_typeof(item->'transplantCropKey') is distinct from 'string'
        or length(item->>'transplantCropKey') not between 1 and 257))
      or (item ? 'sowingLines') <> (item ? 'sowingBatchId')
      or (item ? 'sowingBatchId' and (kind <> 'seedbed_sowing' or jsonb_typeof(item->'sowingBatchId') is distinct from 'string'
        or not private.valid_id(item->>'sowingBatchId')
        or jsonb_typeof(item->'sowingLines') is distinct from 'array' or jsonb_array_length(item->'sowingLines') <> 1)) then
      return false;
    end if;
    ids := array_append(ids, item->>'id');

    -- The names of the instructions written from the plan that a person removed.
    if item ? 'removedWork' and (jsonb_typeof(item->'removedWork') <> 'array'
      or jsonb_array_length(item->'removedWork') > 500
      or exists (select 1 from jsonb_array_elements(item->'removedWork') removed
        where jsonb_typeof(removed) <> 'string' or not private.valid_id(removed#>>'{}'))) then
      return false;
    end if;

    -- The materials to spread: what was chosen for each area, and the lines
    -- once a person has edited them.
    if item ? 'amendments' and (kind not in ('layout', 'care') or jsonb_typeof(item->'amendments') <> 'object'
      or (item->'amendments') - array['choices', 'lines'] <> '{}'::jsonb
      or jsonb_typeof(coalesce(item#>'{amendments,choices}', '{}')) <> 'object'
      or exists (select 1 from jsonb_each(case when jsonb_typeof(item#>'{amendments,choices}') = 'object'
          then item#>'{amendments,choices}' else '{}' end) choice
        where jsonb_typeof(choice.value) <> 'string' or length(choice.value#>>'{}') not between 1 and 128
          or length(choice.key) not between 1 and 128)
      or ((item->'amendments') ? 'lines' and not private.valid_amendments(item#>'{amendments,lines}', false))) then
      return false;
    end if;

    -- A transplant batch: positions of the crop, distinct, and how many
    -- seedlings of them come from the seedbed.
    batch := item->'transplantBatch';
    if batch is not null and (kind <> 'transplant' or jsonb_typeof(batch) is distinct from 'object'
      or batch - array['cropKey', 'source', 'positions', 'seedbedCount', 'sowingBatchId'] <> '{}'::jsonb
      or jsonb_typeof(batch->'cropKey') is distinct from 'string' or length(batch->>'cropKey') not between 1 and 257
      or coalesce(batch->>'source', '') not in ('seedbed', 'external')
      or jsonb_typeof(batch->'positions') is distinct from 'array'
      or jsonb_array_length(batch->'positions') > private.max_plants_per_bed()
      or exists (select 1 from jsonb_array_elements(batch->'positions') p
        where jsonb_typeof(p) is distinct from 'string' or p #>> '{}' !~ '^[0-9]{1,6}:[0-7]:[0-9]{1,6}$')
      or (select count(distinct value) from jsonb_array_elements(batch->'positions')) <> jsonb_array_length(batch->'positions')
      or jsonb_typeof(batch->'seedbedCount') is distinct from 'number'
      or (batch->>'seedbedCount')::numeric <> trunc((batch->>'seedbedCount')::numeric)
      or (batch->>'seedbedCount')::numeric not between 0 and jsonb_array_length(batch->'positions')
      or (batch ? 'sowingBatchId' and (jsonb_typeof(batch->'sowingBatchId') is distinct from 'string'
        or not private.valid_id(batch->>'sowingBatchId')))) then
      return false;
    end if;

    -- The one seedbed line of a sowing batch.
    line := item#>'{sowingLines,0}';
    if line is not null and (not private.valid_crop_identity(line->'crop')
      or jsonb_typeof(line->'planned') is distinct from 'number' or (line->>'planned')::numeric <> trunc((line->>'planned')::numeric)
      or (line->>'planned')::numeric not between 1 and private.max_integer()
      or jsonb_typeof(line->'buffer') is distinct from 'number' or (line->>'buffer')::numeric <> trunc((line->>'buffer')::numeric)
      or (line->>'buffer')::numeric not between 0 and private.max_integer()
      or jsonb_typeof(line->'sources') is distinct from 'array') then
      return false;
    end if;
    for source in select value from jsonb_array_elements(coalesce(line->'sources', '[]')) loop
      if jsonb_typeof(source->'bedId') is distinct from 'string' or length(source->>'bedId') > 128
        or jsonb_typeof(source->'areaId') is distinct from 'string' or length(source->>'areaId') > 128
        or jsonb_typeof(source->'bedName') is distinct from 'string' or length(source->>'bedName') > 100
        or jsonb_typeof(source->'areaNumber') is distinct from 'number'
        or jsonb_typeof(source->'count') is distinct from 'number'
        or (source->>'count')::numeric <> trunc((source->>'count')::numeric)
        or (source->>'count')::numeric not between 0 and private.max_integer() then
        return false;
      end if;
    end loop;

    -- Green manure: the sowing with its cut still to schedule, or the cut of a sowing.
    manure := item->'greenManureDraft';
    if manure is not null and (jsonb_typeof(manure) is distinct from 'object'
      or manure - array['profile', 'cutDate', 'nextCropDate', 'cutDetails'] <> '{}'::jsonb
      or coalesce(manure->>'profile', '') not in ('autumn', 'spring')
      or jsonb_typeof(manure->'cutDate') is distinct from 'string'
      or (manure->>'cutDate' <> '' and not private.valid_day(manure->'cutDate'))
      or (manure ? 'nextCropDate' and not private.valid_day(manure->'nextCropDate'))
      or (manure ? 'cutDetails' and (jsonb_typeof(manure->'cutDetails') is distinct from 'object'
        or (manure->'cutDetails') - array['title', 'notes', 'workRecap', 'workItems'] <> '{}'::jsonb
        or jsonb_typeof(manure#>'{cutDetails,title}') is distinct from 'string' or length(btrim(manure#>>'{cutDetails,title}')) > 120
        or jsonb_typeof(manure#>'{cutDetails,notes}') is distinct from 'string' or not private.valid_notes(manure#>>'{cutDetails,notes}')
        or not private.optional_text(manure->'cutDetails', 'workRecap', 4000)
        or ((manure->'cutDetails') ? 'workItems' and not private.valid_work_items(manure#>'{cutDetails,workItems}'))))) then
      return false;
    end if;
    cut := item->'greenManureCut';
    if cut is not null and (jsonb_typeof(cut) is distinct from 'object'
      or cut - array['profile', 'sowingId', 'nextCropDate'] <> '{}'::jsonb
      or coalesce(cut->>'profile', '') not in ('autumn', 'spring')
      or jsonb_typeof(cut->'sowingId') is distinct from 'string' or not private.valid_id(cut->>'sowingId')
      or (cut ? 'nextCropDate' and not private.valid_day(cut->'nextCropDate'))) then
      return false;
    end if;
  end loop;
  return true;
end; $$;

-- The planner's rows of a draft that are not scheduled yet: one list per
-- draft, which every member of the garden sees and edits. Recording the whole
-- draft empties it.
create table public.garden_draft_activities (
  draft_id uuid primary key references public.garden_drafts(id) on delete cascade,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  activities jsonb not null constraint garden_draft_activities_valid check (private.valid_draft_activities(activities)),
  -- Counts saves of the list, so a save made from an older copy is refused.
  version bigint not null default 1 check (version > 0),
  last_request_id uuid not null,
  last_request_actor uuid references auth.users(id) on delete set null,
  last_request_hash text not null
);
create index garden_draft_activities_garden_idx on public.garden_draft_activities(garden_id);

alter table public.garden_draft_activities enable row level security;
create policy garden_draft_activities_read on public.garden_draft_activities for select to authenticated
  using (garden_id = any (array(select private.my_garden_ids())));
grant select on public.garden_draft_activities to authenticated;

-- ---------------------------------------------------------------------------
-- Records
-- ---------------------------------------------------------------------------
-- What the garden actually looked like, by date: each record stores the whole
-- garden (its scene) as it was after something happened.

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
  title private.title_text not null,
  notes private.notes_text not null default '',
  scene jsonb not null,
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
  -- The numbers of the areas of the activity this record completes, which its title shows where it
  -- holds the mark {#} (see the area_numbers migration); null for any other record.
  area_numbers text check (area_numbers ~ '^\d+(–\d+)?(, \d+(–\d+)?)*$'),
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

-- Records for lists: no scene, the bed's name, the draft a record was made from, and outcomes
-- without positions.
create view public.garden_record_summaries with (security_invoker = true) as
select r.id, r.garden_id, r.record_order, r.record_date, r.kind, r.bed_id,
  r.bed_name,
  r.title, r.notes, r.activity_planned_date, r.source_draft_id, r.version, r.actor_id,
  r.recorded_at, r.updated_at, r.deleted_at,
  (r.plant_outcome - array['groups', 'layoutId', 'layoutVersion']) || jsonb_build_object('groups', (
    select jsonb_agg((g - 'cropKey') || jsonb_build_object('areas', (
      select jsonb_agg(a - 'positions' order by m) from jsonb_array_elements(g->'areas') with ordinality as areas(a, m)))
      order by n)
    from jsonb_array_elements(r.plant_outcome->'groups') with ordinality as groups(g, n))) as plant_outcome,
  r.area_numbers
from public.garden_records r;
grant select on public.garden_record_summaries to authenticated;

-- The latest record of a garden up to a day, or up to now.
create function private.latest_record(p_garden_id uuid, p_until date default null) returns public.garden_records
language sql stable set search_path = '' as $$
  select r from public.garden_records r
  where r.garden_id = p_garden_id and r.deleted_at is null and (p_until is null or r.record_date <= p_until)
  order by r.record_date desc, r.record_order desc limit 1
$$;

-- Whether this version of a draft was recorded as a whole, which settles it.
create function private.draft_version_recorded(p_garden_id uuid, p_draft_id uuid, p_version bigint) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.garden_records
    where garden_id = p_garden_id and source_draft_id = p_draft_id and source_draft_version = p_version
      and kind = 'layout' and activity_planned_date is null and deleted_at is null)
$$;

-- ---------------------------------------------------------------------------
-- Activities
-- ---------------------------------------------------------------------------
-- Work on the garden, scheduled from a draft and later completed.

create table public.garden_activities (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  activity_order bigint generated always as identity unique,
  activity_type text not null check (activity_type in (
    'layout', 'composter', 'planting', 'mulch', 'care', 'harvest', 'other', 'seedbed_sowing', 'transplant',
    'seedbed_loss', 'seedbed_discard')),
  status text not null default 'planned' check (status in ('planned', 'completed', 'cancelled')),
  version bigint not null default 1 check (version > 0),

  -- Scope: the garden, a bed or one area of a bed. Name and number are kept for
  -- display after the bed or area is gone.
  bed_id text,
  bed_name text,
  area_id text,
  area_number integer,

  planned_date date not null check (planned_date between date '0001-01-01' and date '9999-12-31'),
  title private.title_text not null,
  notes private.notes_text not null default '',
  work_recap text not null default '' check (length(work_recap) <= 4000),
  work_items jsonb not null default '[]' check (private.valid_work_items(work_items)),
  -- The materials to spread; what was really spread is set at completion.
  amendments jsonb not null default '[]' check (private.valid_amendments(amendments, true)),
  -- The care rule of the catalogue that care on a bed carries out, for which crops and on which
  -- of its areas: { ruleId, cropIds, areaIds, step? }. Said when the activity is added, and kept.
  care jsonb check (care is null or private.valid_care_link(care)),

  -- Frozen at scheduling.
  source_draft_id uuid references public.garden_drafts(id) on delete set null,
  source_draft_version bigint check (source_draft_version > 0),
  planned_snapshot jsonb,
  activity_changes jsonb,
  seedbed_lines jsonb,
  -- Identifies one dated sowing of a crop, so transplants can name the sowing they draw from.
  sowing_batch_id uuid,
  green_manure_sowing boolean not null default false,
  -- A cut of green manure: { profile, sowingId, nextCropDate, material }.
  green_manure_cut jsonb,
  green_manure_sowing_id uuid references public.garden_activities(id) on delete set null,

  -- Set at completion.
  completed_date date check (completed_date between date '0001-01-01' and date '9999-12-31'),
  completed_notes text,
  completion_record_id uuid unique references public.garden_records(id) on delete set null,
  completed_transplant_positions jsonb,
  completed_transplant_seedbed_count integer check (completed_transplant_seedbed_count >= 0),
  completed_amendments jsonb not null default '[]' check (private.valid_amendments(completed_amendments, true)),

  -- For lists, which do not load the snapshot or the positions.
  completed_transplant_count integer generated always as (jsonb_array_length(completed_transplant_positions)) stored,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_request_id uuid not null,
  last_request_actor uuid references auth.users(id) on delete set null,
  -- Null for a request that is retried through its receipt.
  last_request_hash text,

  -- The numbers of the areas the work names, "3" or "2–4, 6", which its title and instructions show
  -- where they hold the mark {#}. Kept as the areas move (see the area_numbers migration); null for
  -- work that names no area.
  area_numbers text check (area_numbers ~ '^\d+(–\d+)?(, \d+(–\d+)?)*$'),

  constraint garden_activities_completion check ((status = 'completed') = (completed_date is not null)),
  -- coalesce: an area id without its number would make the check unknown, which passes.
  constraint garden_activities_area_scope check (coalesce(
    (area_id is null and area_number is null)
    or (area_id is not null and area_number > 0 and bed_id is not null and activity_changes is not null), false)),
  constraint garden_activities_snapshot_source check ((planned_snapshot is null) = (source_draft_version is null)),
  constraint garden_activities_seedbed_lines check (
    (seedbed_lines is not null) = (activity_type in ('seedbed_sowing', 'transplant'))
    and (seedbed_lines is null or (jsonb_typeof(seedbed_lines) = 'array' and planned_snapshot is not null))
    -- Losses and discards are recorded directly, never planned.
    and (activity_type not in ('seedbed_loss', 'seedbed_discard') or status = 'completed')),
  constraint garden_activities_amendments check (
    (amendments = '[]' and completed_amendments = '[]') or (activity_type in ('layout', 'care') and bed_id is not null
      and (status = 'completed' or completed_amendments = '[]'))),
  constraint garden_activities_green_manure_cut check (green_manure_cut is not null or green_manure_sowing_id is null),
  constraint garden_activities_care check (care is null or (activity_type = 'care' and bed_id is not null))
);
create index garden_activities_garden_idx on public.garden_activities(garden_id, activity_order);
-- A sowing of green manure has one cut, a sowing batch one sowing.
create unique index garden_activities_green_manure_cut_idx on public.garden_activities(green_manure_sowing_id)
  where green_manure_sowing_id is not null and status in ('planned', 'completed');
create unique index garden_activities_sowing_batch_idx on public.garden_activities(garden_id, sowing_batch_id)
  where sowing_batch_id is not null;
-- For the foreign keys: the cut index above leaves out cancelled cuts, so a
-- sowing's removal could not use it, and a draft's removal clears its link.
create index garden_activities_green_manure_sowing_idx on public.garden_activities(green_manure_sowing_id)
  where green_manure_sowing_id is not null;
create index garden_activities_source_draft_idx on public.garden_activities(source_draft_id)
  where source_draft_id is not null;
-- The overlap, transplant-reservation and transplant-date checks read only a
-- garden's planned work, which stays small as its history grows.
create index garden_activities_planned_idx on public.garden_activities(garden_id) where status = 'planned';

-- One row per scheduling or direct-recording request, so a retry returns the
-- activities of the first attempt.
create table public.garden_activity_receipts (
  garden_id uuid not null references public.gardens(id) on delete cascade,
  request_id uuid not null,
  actor_id uuid references auth.users(id) on delete set null,
  request_hash text not null,
  activity_ids uuid[] not null,
  primary key (garden_id, request_id)
);

alter table public.garden_activities enable row level security;
alter table public.garden_activity_receipts enable row level security;
create policy garden_activities_read on public.garden_activities for select to authenticated
  using (garden_id = any (array(select private.my_garden_ids())));
grant select on public.garden_activities to authenticated;

-- ---------------------------------------------------------------------------
-- Seedbed
-- ---------------------------------------------------------------------------
-- Seedlings raised before they go into the beds: each event adds to or takes
-- from the stock of one or more crops.

create table public.garden_seedbed_events (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  -- The activity that caused the event; one event per activity.
  activity_id uuid not null unique references public.garden_activities(id) on delete cascade,
  -- For a transplant, the record of the bed it went into. The event follows
  -- that record's date and deletion.
  record_id uuid unique references public.garden_records(id) on delete cascade,
  event_order bigint generated always as identity,
  event_date date not null check (event_date between date '0001-01-01' and date '9999-12-31'),
  kind text not null check (kind in ('seedbed_sowing', 'transplant', 'seedbed_loss', 'seedbed_discard')),
  notes private.notes_text not null,
  -- [{ crop, sown, transplanted, lost, discarded, area? }]
  changes jsonb not null check (jsonb_typeof(changes) = 'array'),
  deleted_at timestamptz,
  constraint garden_seedbed_events_record check ((record_id is not null) = (kind = 'transplant'))
);
create index garden_seedbed_events_garden_idx on public.garden_seedbed_events(garden_id, event_order);

alter table public.garden_seedbed_events enable row level security;
create policy garden_seedbed_events_read on public.garden_seedbed_events for select to authenticated
  using (garden_id = any (array(select private.my_garden_ids())));
grant select on public.garden_seedbed_events to authenticated;

-- ---------------------------------------------------------------------------
-- Notes
-- ---------------------------------------------------------------------------
-- Dated observations about the garden, a bed, an area, a composter, the
-- seedbed or one of its crops, with an optional photo.

create table public.garden_notes (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  target_kind text not null,
  target_id text,
  bed_id text,
  -- Kept so the note still says what it was about after the target is gone.
  target_label text,
  observed_on date not null check (observed_on between date '0001-01-01' and date '9999-12-31'),
  body text not null check (body ~ '[^[:space:]]' and char_length(body) <= 5000),
  category text check (category in ('observation', 'pest', 'growth', 'harvest', 'maintenance')),
  photo_path text unique references public.photo_uploads(path),
  version bigint not null default 1 check (version > 0),
  author_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  last_request_id uuid not null,
  last_request_actor uuid references auth.users(id) on delete set null,
  last_request_hash text not null,
  constraint garden_notes_target_shape check (coalesce(case
    when target_kind in ('garden', 'seedbed') then target_id is null and bed_id is null and target_label is null
    when target_kind in ('bed', 'composter', 'seedbed_crop') then target_id <> '' and bed_id is null
      and char_length(target_label) between 1 and 300
    when target_kind = 'area' then target_id <> '' and bed_id <> '' and char_length(target_label) between 1 and 300
  end, false))
);
create index garden_notes_feed_idx on public.garden_notes(garden_id, observed_on desc, created_at desc, id desc);
create index garden_notes_target_idx on public.garden_notes(garden_id, target_kind, target_id, bed_id);

alter table public.garden_notes enable row level security;
create policy garden_notes_read on public.garden_notes for select to authenticated
  using (garden_id = any (array(select private.my_garden_ids())));
grant select on public.garden_notes to authenticated;

-- The photos of work done: of a completed activity, or of a record no activity
-- stands for, such as a harvest. Up to three each, in the order they are shown;
-- the row goes when the photo does. An order may change hands within a statement.
create table public.garden_work_photos (
  photo_path text primary key references public.photo_uploads(path),
  garden_id uuid not null references public.gardens(id) on delete cascade,
  activity_id uuid references public.garden_activities(id) on delete cascade,
  record_id uuid references public.garden_records(id) on delete cascade,
  photo_order smallint not null constraint garden_work_photos_order check (photo_order between 1 and 3),
  constraint garden_work_photos_work check (num_nonnulls(activity_id, record_id) = 1),
  constraint garden_work_photos_of_activity unique (activity_id, photo_order) deferrable,
  constraint garden_work_photos_of_record unique (record_id, photo_order) deferrable
);
create index garden_work_photos_garden_idx on public.garden_work_photos(garden_id);
alter table public.garden_work_photos enable row level security;
create policy garden_work_photos_read on public.garden_work_photos for select to authenticated
  using (garden_id = any (array(select private.my_garden_ids())));
grant select on public.garden_work_photos to authenticated;

-- The final photos of a day of work: of the whole garden, or of one of its beds.
-- Up to three each, in the order they are shown; the row goes when the photo does.
create table public.garden_day_photos (
  photo_path text primary key references public.photo_uploads(path),
  garden_id uuid not null references public.gardens(id) on delete cascade,
  day date not null constraint garden_day_photos_day check (day between date '0001-01-01' and date '9999-12-31'),
  bed_id text constraint garden_day_photos_bed check (char_length(bed_id) between 1 and 128),
  photo_order smallint not null constraint garden_day_photos_order check (photo_order between 1 and 3),
  constraint garden_day_photos_of_day unique nulls not distinct (garden_id, day, bed_id, photo_order) deferrable
);
alter table public.garden_day_photos enable row level security;
create policy garden_day_photos_read on public.garden_day_photos for select to authenticated
  using (garden_id = any (array(select private.my_garden_ids())));
grant select on public.garden_day_photos to authenticated;

-- The ids of deleted notes, so that a late retry of a note's create or edit
-- answers that the note is gone instead of writing it again. Written only by
-- delete_garden_note and read by nobody in the app: row security is on with no
-- policy and members have no grant. The ids go with their garden.
create table public.garden_note_deletions (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade
);
create index garden_note_deletions_garden_idx on public.garden_note_deletions(garden_id);
alter table public.garden_note_deletions enable row level security;

-- ---------------------------------------------------------------------------
-- Care put aside
-- ---------------------------------------------------------------------------
-- The care a crop asks for after planting is worked out from the planted garden
-- and the catalogue, and never stored. Only what the garden's people decide about
-- it is: a care they do not follow for a crop, and an occurrence they skip.
-- `rule_id` is the care rule as first written, which may have left the catalogue
-- since. A skipped occurrence names its bed, the areas of it, and the day it
-- counts as dealt with: the care comes back as if it had been done that day.
create table public.garden_care_marks (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  mark_order bigint generated always as identity unique,
  kind text not null check (kind in ('skipped', 'not_followed')),
  rule_id uuid not null,
  crop_id text not null,
  bed_id text,
  area_ids jsonb,
  day date,
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  -- coalesce: a missing value would make the check unknown, which passes.
  constraint garden_care_marks_shape check (coalesce(case kind
    when 'not_followed' then private.valid_id(crop_id) and bed_id is null and area_ids is null and day is null
    else private.valid_id(bed_id) and day between date '0001-01-01' and date '9999-12-31'
      and private.valid_care_link(jsonb_build_object('ruleId', rule_id, 'cropIds', jsonb_build_array(crop_id),
        'areaIds', area_ids))
  end, false))
);
create index garden_care_marks_garden_idx on public.garden_care_marks(garden_id, mark_order);
-- A care is not followed for a crop once.
create unique index garden_care_marks_not_followed_idx on public.garden_care_marks(garden_id, rule_id, crop_id)
  where kind = 'not_followed';

alter table public.garden_care_marks enable row level security;
create policy garden_care_marks_read on public.garden_care_marks for select to authenticated
  using (garden_id = any (array(select private.my_garden_ids())));
grant select on public.garden_care_marks to authenticated;

-- ---------------------------------------------------------------------------
-- Calendar feed
-- ---------------------------------------------------------------------------
-- A private feed of a garden's work for calendar apps, one per garden.

-- A feed's filters name at least one known value, each once.
create function private.valid_calendar_filter(p_values text[], p_known text[]) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(cardinality(p_values) > 0 and array_ndims(p_values) = 1 and p_values <@ p_known
    and cardinality(p_values) = (select count(distinct value) from unnest(p_values) value), false)
$$;

create function private.valid_calendar_statuses(p_statuses text[]) returns boolean
language sql immutable set search_path = '' as $$
  select private.valid_calendar_filter(p_statuses, array['planned', 'completed'])
$$;

create function private.valid_calendar_activity_types(p_activity_types text[]) returns boolean
language sql immutable set search_path = '' as $$
  select private.valid_calendar_filter(p_activity_types, array['layout', 'planting', 'mulch', 'care', 'harvest',
    'other', 'seedbed_sowing', 'transplant', 'composter', 'seedbed_loss', 'seedbed_discard'])
$$;

create table public.garden_calendar_subscriptions (
  garden_id uuid primary key references public.gardens(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  feed_id uuid not null unique default gen_random_uuid(),
  statuses text[] not null check (private.valid_calendar_statuses(statuses)),
  activity_types text[] not null check (private.valid_calendar_activity_types(activity_types))
);
alter table public.garden_calendar_subscriptions enable row level security;
