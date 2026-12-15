-- Activities: work on the garden, scheduled from a draft and later completed.
--
-- Reviewing a draft compares it with the garden as recorded and proposes the
-- work that leads from one to the other. Scheduling freezes a proposal into an
-- activity: its changes, the draft scene it aims at, and any seedbed quantities
-- or ground work. Completing an activity applies its changes to the garden and
-- writes a record (see the completion migration).
--
-- An activity is frozen once scheduled: only its date, title, notes and
-- checklist can be revised. The exception is a planned transplant batch, whose
-- positions can be changed.
begin;

create table public.garden_activities (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  activity_order bigint generated always as identity unique,
  activity_type text not null check (activity_type in (
    'layout', 'planting', 'mulch', 'care', 'harvest', 'other', 'seedbed_sowing', 'transplant',
    'seedbed_loss', 'seedbed_discard', 'apply_product', 'prepare_ground')),
  status text not null default 'planned' check (status in ('planned', 'completed', 'cancelled')),
  version bigint not null default 1 check (version > 0),

  -- Scope: the garden, a bed or one area of a bed. Name and number are kept for
  -- display after the bed or area is gone.
  bed_id text,
  bed_name text,
  area_id text,
  area_number integer,

  planned_date date not null check (planned_date between date '0001-01-01' and date '9999-12-31'),
  title text not null check (length(btrim(title)) between 1 and 120),
  notes text not null default '' check (length(notes) <= 2000),
  work_recap text not null default '' check (length(work_recap) <= 4000),
  work_items jsonb not null default '[]' check (private.valid_work_items(work_items)),

  -- Frozen at scheduling.
  source_draft_id uuid references public.garden_drafts(id) on delete set null,
  source_draft_version bigint check (source_draft_version > 0),
  planned_snapshot jsonb check (planned_snapshot is null or private.valid_scene(planned_snapshot)),
  activity_changes jsonb,
  seedbed_plan jsonb,
  -- Identifies one dated sowing of a crop, so transplants can name the sowing they draw from.
  sowing_batch_id uuid,
  green_manure_sowing boolean not null default false,
  -- A cut of green manure: { profile, sowingId, nextCropDate, material }.
  green_manure_cut jsonb,
  green_manure_sowing_id uuid references public.garden_activities(id) on delete set null,
  -- { work, bounds, product?, total?, anchor?, planting? }
  ground_work jsonb,
  ground_work_id uuid generated always as ((ground_work#>>'{work,id}')::uuid) stored,

  -- Set at completion.
  completed_date date check (completed_date between date '0001-01-01' and date '9999-12-31'),
  completed_notes text,
  completion_record_id uuid unique references public.garden_records(id) on delete set null,
  actual_product_amount numeric,
  completed_transplant_positions jsonb,
  completed_transplant_seedbed_count integer check (completed_transplant_seedbed_count >= 0),

  -- For lists, which do not load the snapshot or the positions.
  completed_transplant_count integer generated always as (jsonb_array_length(completed_transplant_positions)) stored,

  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_request_id uuid not null,
  last_request_actor uuid references auth.users(id) on delete set null,
  -- Null for a request that is retried through its receipt.
  last_request_hash text,

  constraint garden_activities_completion check ((status = 'completed') = (completed_date is not null)),
  constraint garden_activities_area_scope check (
    (area_id is null and area_number is null)
    or (area_id is not null and area_number > 0 and bed_id is not null and activity_changes is not null)),
  constraint garden_activities_snapshot_source check ((planned_snapshot is null) = (source_draft_version is null)),
  constraint garden_activities_seedbed_plan check (
    (seedbed_plan is not null) = (activity_type in ('seedbed_sowing', 'transplant'))
    and (seedbed_plan is null or (jsonb_typeof(seedbed_plan) = 'array' and planned_snapshot is not null))
    -- Losses and discards are recorded directly, never planned.
    and (activity_type not in ('seedbed_loss', 'seedbed_discard') or status = 'completed')),
  constraint garden_activities_green_manure_cut check (green_manure_cut is not null or green_manure_sowing_id is null),
  constraint garden_activities_ground_work check (
    -- Product and preparation activities carry ground work; a bed preparation
    -- that only changes areas carries changes instead.
    ((ground_work is not null) = (activity_type in ('apply_product', 'prepare_ground'))
      or (activity_type = 'prepare_ground' and bed_id is not null and area_id is null and ground_work is null
        and activity_changes is not null and activity_changes <> '[]'::jsonb))
    and (ground_work is null or (bed_id is not null
      and ground_work#>>'{work,type}' is not distinct from activity_type
      and (activity_changes = '[]'::jsonb or activity_type = 'prepare_ground')))
    -- A product goes on one area, and the amount applied is known once done.
    and (ground_work->'product' is null or area_id is not null)
    and (activity_type <> 'apply_product' or (area_id is not null and ground_work->'product' is not null))
    and ((actual_product_amount is not null) = (ground_work->'product' is not null and status = 'completed'))
    and (actual_product_amount is null or (actual_product_amount > 0 and actual_product_amount <= 9007199254740991)))
);
create index garden_activities_garden_idx on public.garden_activities(garden_id, activity_order);
-- A sowing of green manure has one cut, a piece of ground work one activity,
-- a sowing batch one sowing.
create unique index garden_activities_green_manure_cut_idx on public.garden_activities(green_manure_sowing_id)
  where green_manure_sowing_id is not null and status in ('planned', 'completed');
create unique index garden_activities_ground_work_idx on public.garden_activities(garden_id, ground_work_id)
  where ground_work_id is not null and status in ('planned', 'completed');
create unique index garden_activities_sowing_batch_idx on public.garden_activities(garden_id, sowing_batch_id)
  where sowing_batch_id is not null;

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
  using (exists (select 1 from public.gardens g where g.id = garden_id));
grant select on public.garden_activities to authenticated;

-- Two planned transplant batches of one crop into one area cannot share a date.
create function private.check_transplant_date(activity public.garden_activities) returns void
language plpgsql set search_path = '' as $$
begin
  if activity.status = 'planned' and activity.activity_changes#>'{0,transplantBatch,seedbedCount}' is not null
    and exists (select 1 from public.garden_activities other
      where other.garden_id = activity.garden_id and other.id <> activity.id and other.status = 'planned'
        and other.source_draft_id = activity.source_draft_id and other.planned_date = activity.planned_date
        and other.bed_id = activity.bed_id and other.area_id = activity.area_id
        and other.activity_changes#>>'{0,transplantBatch,cropKey}' = activity.activity_changes#>>'{0,transplantBatch,cropKey}') then
    raise exception 'Edit the transplant already scheduled for this date' using errcode = 'P4526';
  end if;
end;
$$;

create function private.check_new_activity() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform private.check_transplant_date(new);
  return new;
end;
$$;
create trigger garden_activities_check_new before insert on public.garden_activities
for each row execute function private.check_new_activity();

create function private.protect_activity() returns trigger
language plpgsql set search_path = '' as $$
declare
  sowing_date date;
begin
  if new.planned_date is distinct from old.planned_date then
    perform private.check_transplant_date(new);
  end if;

  -- A green manure cut follows its sowing: the sowing cannot be cancelled or
  -- moved past a planned cut, and the cut cannot be moved before the sowing.
  if old.status = 'planned' and (new.status = 'cancelled' or new.planned_date is distinct from old.planned_date)
    and exists (
      select 1 from public.garden_activities cut
      where cut.status = 'planned' and cut.green_manure_sowing_id = old.id
        and (new.status = 'cancelled' or cut.planned_date < new.planned_date)
    ) then
    if new.status = 'cancelled' then
      raise exception 'Cancel the linked cut first' using errcode = 'P4516';
    end if;
    raise exception 'The cut must follow sowing' using errcode = 'P4519';
  end if;
  if old.green_manure_cut is not null and new.status = 'planned' and new.planned_date is distinct from old.planned_date then
    select coalesce(completed_date, planned_date) into sowing_date from public.garden_activities
      where id = old.green_manure_sowing_id;
    if new.planned_date < sowing_date then
      raise exception 'The cut must follow sowing' using errcode = 'P4519';
    end if;
  end if;

  -- What was scheduled stays as scheduled.
  if new.ground_work is distinct from old.ground_work
    or (old.activity_changes is not null and (
      new.activity_type is distinct from old.activity_type or new.bed_id is distinct from old.bed_id
      or new.area_id is distinct from old.area_id or new.planned_snapshot is distinct from old.planned_snapshot
      or new.green_manure_cut is distinct from old.green_manure_cut
      or new.green_manure_sowing is distinct from old.green_manure_sowing
      or ((new.seedbed_plan is distinct from old.seedbed_plan or new.activity_changes is distinct from old.activity_changes)
        and not coalesce(old.status = 'planned' and new.status = 'planned'
          and old.activity_changes#>'{0,transplantBatch}' is not null
          and new.activity_changes#>'{0,transplantBatch}' is not null, false)))) then
    raise exception 'Review this activity in the draft planner' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger garden_activities_protect before update on public.garden_activities
for each row execute function private.protect_activity();

-- ---------------------------------------------------------------------------
-- Review: what a draft would change
-- ---------------------------------------------------------------------------

-- Proposed work that turns `base` into `target`. Layout changes are grouped as
-- narrowly as they can be applied on their own: per area, else per bed, else
-- the whole garden. Plantings and mulch are proposed per area.
create function private.draft_proposals(base jsonb, target jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  proposals jsonb := '[]'; layout jsonb; scoped jsonb; change jsonb; bed_id text;
begin
  layout := private.scene_changes(base,target,'layout',null,null);
  if exists (select 1 from jsonb_array_elements(layout) where value->>'facet'='garden') or exists (
    select 1 from jsonb_array_elements(layout) where value->>'facet'='bed' and
      not private.changes_fit(base,private.scene_changes(base,target,'layout',value->>'bed',null))
  ) then
    proposals := proposals || jsonb_build_array(jsonb_build_object('type','layout','changes',layout));
  else
    for bed_id in select distinct value->>'bed' from jsonb_array_elements(layout) order by 1 loop
      scoped := private.scene_changes(base,target,'layout',bed_id,null);
      if exists (select 1 from jsonb_array_elements(scoped) where value->>'facet'='bed'
        or not private.changes_fit(base,jsonb_build_array(value))) then
        proposals := proposals || jsonb_build_array(jsonb_build_object('type','layout','bedId',bed_id,'changes',scoped));
      else
        for change in select value from jsonb_array_elements(scoped) loop
          proposals := proposals || jsonb_build_array(jsonb_build_object('type','layout','bedId',bed_id,
            'areaId',change->>'area','changes',jsonb_build_array(change)));
        end loop;
      end if;
    end loop;
  end if;
  for change in select value from jsonb_array_elements(private.scene_changes(base,target,'planting',null,null)
    || private.scene_changes(base,target,'mulch',null,null)) loop
    proposals := proposals || jsonb_build_array(jsonb_build_object('type',
      case when change->>'facet'='crop' then 'planting' else 'mulch' end,
      'bedId',change->>'bed','areaId',change->>'area','changes',jsonb_build_array(change)));
  end loop;
  return proposals;
end;
$$;

-- Proposals with a bed's area removals, crop-clearing resizes and one-for-one
-- replacements gathered into a single bed preparation. Areas that a planned
-- activity (`planned_changes`) already works on are left alone.
create function private.bed_preparation_proposals(proposals jsonb, planned_changes jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  with listed as (
    select proposal, n, proposal->>'bedId' as bed, proposal->'changes' as changes
    from jsonb_array_elements(proposals) with ordinality as p(proposal, n)
  ), available as (
    select * from listed p
    where p.proposal->>'type'='layout' and p.bed is not null and not exists (
      select 1 from jsonb_array_elements(planned_changes) pending
      cross join lateral jsonb_array_elements(p.changes) proposed
      where proposed->'bed'=pending->'bed' and proposed->'area'=pending->'area'
        and (proposed->>'facet'=pending->>'facet' or
          (proposed->>'facet' in ('area','prepare-area') and pending->>'facet' in ('area','prepare-area')))
    )
  ), layouts as (
    select p.n,p.bed,p.proposal,c.change,c.m
    from available p cross join lateral jsonb_array_elements(p.changes) with ordinality as c(change,m)
  ), replacements as (
    select bed,
      count(*) filter (where change->>'facet'='area' and change->'after'='null'::jsonb) as removals,
      count(*) filter (where change->>'facet'='area' and change->'before'='null'::jsonb) as additions,
      bool_or(change->>'facet'='area' and change->'after'='null'::jsonb and jsonb_array_length(proposal->'changes')>1) as grouped_removal
    from layouts group by bed
  ), preparation_proposals as (
    select distinct l.n
    from layouts l join replacements r using (bed)
    where l.change->>'facet'='prepare-area'
      or (l.change->>'facet'='area' and l.change->'after'='null'::jsonb)
      or (r.removals=1 and r.additions=1 and not r.grouped_removal
        and l.change->>'facet'='area' and l.change->'before'='null'::jsonb)
  ), bed_work as (
    select bed,min(n) as n,jsonb_agg(change order by n,m) as changes
    from layouts join preparation_proposals using (n) group by bed
  )
  select coalesce(jsonb_agg(proposal order by n),'[]'::jsonb)
  from (
    select n,proposal from listed where n not in (select n from preparation_proposals)
    union all
    select n,jsonb_build_object('type','prepare_ground','bedId',bed,'preparationAreaChanges',true,'changes',changes)
    from bed_work
  ) revised
$$;

-- The garden as recorded up to `p_today`, the work that leads from it to the
-- draft, the draft's activities so far and the positions that planned
-- transplants have reserved.
create function public.review_garden_draft(p_garden_id uuid, p_draft_id uuid, p_version bigint, p_today date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; latest public.garden_records; base jsonb; target jsonb;
begin
  garden := private.lock_garden(p_garden_id);
  if p_today is null then raise exception 'Review a saved draft' using errcode = '22023'; end if;
  target := private.draft_scene(garden, p_draft_id, p_version);
  latest := private.latest_record(garden.id, p_today);
  base := coalesce(latest.scene, private.empty_scene(garden));
  return jsonb_build_object(
    'base', base, 'baseId', latest.id, 'baseVersion', coalesce(latest.version, garden.version),
    'proposals', private.draft_proposals(base, target),
    -- Planned work, finished or cancelled work that still shapes the plan, then
    -- whatever else this version of the draft already settled.
    'related', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'date', a.planned_date,
          'type', a.activity_type, 'bedId', a.bed_id, 'areaId', a.area_id, 'changes', a.activity_changes,
          'seedbedPlan', a.seedbed_plan, 'status', a.status, 'sourceVersion', a.source_draft_version,
          'completedDate', a.completed_date, 'groundWork', a.ground_work,
          'greenManureCut', a.green_manure_cut - 'material')
        || jsonb_strip_nulls(jsonb_build_object('sowingBatchId', a.sowing_batch_id))
        || case when a.activity_changes#>'{0,transplantBatch}' is null then '{}'::jsonb else
          jsonb_strip_nulls(jsonb_build_object('transplantBatch', a.activity_changes#>'{0,transplantBatch}',
            'completedTransplantPositions', a.completed_transplant_positions,
            'completedTransplantSeedbedCount', a.completed_transplant_seedbed_count)) end
        order by shaping.plan desc, a.planned_date, a.activity_order)
      from public.garden_activities a
      cross join lateral (select a.status = 'planned'
        or (a.status = 'completed' and (a.ground_work is not null or a.green_manure_cut is not null
          or a.green_manure_sowing or a.activity_type in ('seedbed_sowing', 'planting', 'transplant')))
        or (a.status = 'cancelled' and (a.ground_work is not null or a.green_manure_cut is not null
          or a.activity_type in ('planting', 'transplant'))) as plan) shaping
      where a.garden_id = garden.id and a.source_draft_id = p_draft_id
        and (shaping.plan or a.source_draft_version = p_version)
    ), '[]'::jsonb),
    'transplantReservations', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'bedId', a.bed_id, 'areaId', a.area_id, 'changes', a.activity_changes))
      from public.garden_activities a
      where a.garden_id = garden.id and a.status = 'planned' and a.activity_type = 'transplant'
    ), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------
-- Scheduling
-- ---------------------------------------------------------------------------

-- Turns the crop change of a transplant into a batch of positions:
-- { cropKey, positions, source | seedbedCount, sowingBatchId? }. With
-- `seedbedCount`, that many seedlings come from the seedbed and the rest from
-- elsewhere.
create function private.scope_transplant_batch(change jsonb, batch jsonb, base jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  positions jsonb := batch->'positions';
  target_crop jsonb := private.position_crop(nullif(change->'after','null'));
  source text := batch->>'source';
  home_grown numeric; sowing_id uuid; current_area jsonb; occupied jsonb; result jsonb;
begin
  if batch ? 'seedbedCount' then
    if jsonb_typeof(batch->'seedbedCount') is distinct from 'number'
      or jsonb_typeof(positions) is distinct from 'array' then
      raise exception 'Check the number of home-grown seedlings' using errcode='P4525';
    end if;
    home_grown := (batch->>'seedbedCount')::numeric;
    if home_grown<>trunc(home_grown) or home_grown not between 0 and jsonb_array_length(positions) then
      raise exception 'Check the number of home-grown seedlings' using errcode='P4525';
    end if;
    source := case when home_grown>0 then 'seedbed' else 'external' end;
  end if;
  if jsonb_typeof(positions) is distinct from 'array' or coalesce(source,'') not in ('seedbed','external')
    or coalesce(batch->>'cropKey','')='' or target_crop->>'kind' is distinct from 'rows' then
    raise exception 'Choose transplant positions and a seedling source' using errcode='P4525';
  end if;
  if jsonb_array_length(positions) not between 1 and 20000 then
    raise exception 'Choose at least one transplant position' using errcode='P4525';
  end if;
  if (select count(distinct value) from jsonb_array_elements(positions))<>jsonb_array_length(positions)
    or (select count(*) from private.transplant_positions(target_crop || (change#>'{bounds,area}')) slot
      join jsonb_array_elements_text(positions) p(id) on p.id=slot.position_id
      where slot.crop_key=batch->>'cropKey')<>jsonb_array_length(positions) then
    raise exception 'Review the transplant positions for this crop' using errcode='P4525';
  end if;
  select value into current_area from jsonb_array_elements(private.bed_areas(private.scene_bed(base,change->>'bed')))
    where value->>'id'=change->>'area';
  if current_area ? 'occupiedPlantPositions' and
    (private.position_crop(private.area_crop(current_area)) is distinct from target_crop
      or private.bounds(current_area) is distinct from change#>'{bounds,area}') then
    raise exception 'Prepare the partially planted area before changing its layout' using errcode='P4510';
  end if;
  occupied := private.occupied_positions(current_area,target_crop);
  if exists (select 1 from jsonb_array_elements_text(positions) p(id)
    join jsonb_array_elements_text(occupied) o(id) using (id)) then
    raise exception 'Some transplant positions are already planted' using errcode='P4513';
  end if;
  result := change || jsonb_build_object('facet','transplant-positions','after',target_crop,'cropKey',batch->>'cropKey',
    'transplantBatch',jsonb_build_object('cropKey',batch->>'cropKey','source',source,'positions',positions));
  if batch ? 'seedbedCount' then
    result := jsonb_set(result,'{transplantBatch,seedbedCount}',to_jsonb(home_grown::integer));
  end if;
  if batch ? 'sowingBatchId' then
    sowing_id := (batch->>'sowingBatchId')::uuid;
    if sowing_id is null then raise exception 'Choose a seedbed sowing' using errcode='P4502'; end if;
    result := jsonb_set(result,'{transplantBatch,sowingBatchId}',to_jsonb(sowing_id));
  end if;
  return result;
end;
$$;

-- Marks the crop changes of a mixed area as the transplant of one of its
-- crops, so the others can follow on their own dates.
create function private.scope_transplant_crop(changes jsonb, draft jsonb, crop text) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare change jsonb; target_keys jsonb; all_keys jsonb; pending jsonb; result jsonb := '[]';
begin
  for change in select value from jsonb_array_elements(changes) loop
    select coalesce(jsonb_agg(key order by key) filter (where draft#>'{seedbed,links}' @>
        jsonb_build_array(jsonb_build_object('bedId',change->>'bed','areaId',change->>'area','cropKey',key))),'[]'),
      coalesce(jsonb_agg(key order by key),'[]') into target_keys, all_keys from (
      select distinct private.seedbed_crop_key(entry->'plant') as key
      from jsonb_array_elements(case when change#>>'{after,pattern,kind}'='single'
        then jsonb_build_array(change#>'{after,pattern}')
        else coalesce(change#>'{after,pattern,entries}','[]') end) entry
    ) crops;
    -- The second crop can be added manually after the first one is recorded.
    if jsonb_array_length(target_keys)=1 then target_keys := all_keys; end if;
    pending := change#>'{before,pendingTransplantCropKeys}';
    if pending is not null then
      if (change->'before') - 'pendingTransplantCropKeys' is distinct from change->'after' then
        raise exception 'The partially planted area changed' using errcode='P4510';
      end if;
      if not pending ? crop then
        raise exception 'This crop has already been transplanted' using errcode='P4513';
      end if;
    end if;
    if jsonb_array_length(target_keys)>1 or pending is not null then
      change := change || jsonb_build_object('facet','transplant-crop','cropKey',crop,'cropKeys',target_keys);
    end if;
    result := result || jsonb_build_array(change);
  end loop;
  return result;
end; $$;

-- The ground work an activity will carry: the draft's product application or
-- preparation, or a bed preparation advised for an upcoming planting, with its
-- footprint, the product as it is now and the total amount.
create function private.frozen_ground_work(raw_draft jsonb, item jsonb, p_garden_id uuid, ids uuid[], p_draft_id uuid, base jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare bed jsonb; area jsonb; work jsonb; bounds jsonb; amount numeric; product public.products;
  anchor jsonb; anchor_activity public.garden_activities; application jsonb; planting jsonb; normalized_area jsonb;
  preparation jsonb := item->'bedPreparation';
begin
  bed := private.scene_bed(raw_draft,item->>'bedId');
  if item->>'areaId' is not null then
    select value into area from jsonb_array_elements(private.bed_areas(bed)) where value->>'id'=item->>'areaId';
    if area is null then raise exception 'Choose a saved area' using errcode='22023'; end if;
  end if;
  if preparation is not null then
    if item->>'activityType' is distinct from 'prepare_ground' or area is null or (preparation->>'id')::uuid is null
      or not (preparation ? 'application') then raise exception 'Choose an area and review the preparation' using errcode='22023'; end if;
    select value into normalized_area from jsonb_array_elements(private.bed_areas(bed)) where value->>'id'=item->>'areaId';
    planting := private.area_crop(normalized_area-'groundWork');
    if planting is null or not (
      exists(select 1 from jsonb_array_elements(private.scene_changes(base,private.strip_ground_work(raw_draft),
        'planting',item->>'bedId',item->>'areaId')) c where c->>'facet'='crop' and c->'after'=planting)
      or exists(select 1 from public.garden_activities t cross join lateral jsonb_array_elements(t.activity_changes) c
        where t.garden_id=p_garden_id and t.source_draft_id=p_draft_id and t.status='planned'
          and t.activity_type in ('planting','transplant') and t.bed_id=item->>'bedId' and t.area_id=item->>'areaId'
          and c->>'facet'='crop' and c->'after'=planting)
    ) then raise exception 'Review the upcoming planting in this area' using errcode='40001'; end if;

    if exists (select 1 from public.garden_activities t
      where t.garden_id=p_garden_id and t.source_draft_id=p_draft_id and t.status in ('planned','completed')
        and t.area_id=item->>'areaId' and t.bed_id=item->>'bedId' and t.ground_work->'planting'=planting
        and not exists(select 1 from public.garden_activities p cross join lateral jsonb_array_elements(p.activity_changes) c
          where p.garden_id=t.garden_id and p.source_draft_id=p_draft_id and p.bed_id=t.bed_id and p.area_id=t.area_id
            and p.status='completed' and p.activity_type in ('planting','transplant')
            and c->>'facet'='crop' and c->'after'=planting
            and (p.id::text=t.ground_work#>>'{anchor,taskId}' or
                 (t.ground_work#>>'{anchor,taskId}' is null and p.completed_date>=coalesce(t.completed_date,t.planned_date))))
    ) then raise exception 'This area already has preparation for its planting' using errcode='P4513'; end if;

    application := nullif(preparation->'application','null'::jsonb);
    work := jsonb_build_object('id',preparation->>'id','type','prepare_ground','phase','bed_preparation',
      'title',btrim(item->>'title'),'notes',btrim(coalesce(item->>'notes','')));
    if application is not null then
      if not private.valid_ground_work(jsonb_build_array(work||application||'{"type":"apply_product"}'),true) then
        raise exception 'Check the preparation dose' using errcode='22023';
      end if;
      work := work||jsonb_build_object('application',jsonb_build_object('productId',application->'productId','dose',application->'dose'));
    end if;
  else
    select value into work from jsonb_array_elements(case when area is null then bed#>'{areaPlan,groundWork}' else area->'groundWork' end)
      where value->>'id'=item->>'groundWorkId';
    if work is null or work->>'type' is distinct from item->>'activityType' then
      raise exception 'Review the saved application or preparation' using errcode='40001';
    end if;
    if work->>'type'='apply_product' then application := work; end if;
  end if;
  bounds := private.ground_footprint(bed,area);
  if application is not null then
    if area->>'kind' not in ('rows','broadcast') then raise exception 'Choose an intended planting area' using errcode='22023'; end if;
    select * into product from public.products where id=(application->>'productId')::uuid and not archived for share;
    if product.id is null then raise exception 'Choose an active product' using errcode='P4520'; end if;
    amount := (application#>>'{dose,amount}')::numeric;
    if application#>>'{dose,basis}'='area' then
      amount := amount*(bounds->>'widthCm')::numeric*(bounds->>'lengthCm')::numeric/10000;
    end if;
    if amount<=0 or amount>9007199254740991 then raise exception 'Check the application amount' using errcode='22023'; end if;
  end if;
  anchor := item->'groundAnchor';
  if anchor is not null then
    if coalesce((anchor->>'date')::date between date '0001-01-01' and date '9999-12-31',false) is not true then
      raise exception 'Choose a valid planting date' using errcode='22023';
    end if;
    if anchor->>'taskId' is not null or anchor->>'batch'='true' then
      select t.* into anchor_activity from public.garden_activities t where t.garden_id=p_garden_id
        and t.activity_type in ('planting','transplant') and t.status in ('planned','completed')
        and t.bed_id=item->>'bedId' and t.area_id is not distinct from item->>'areaId'
        and (case when anchor->>'taskId' is not null then t.id=(anchor->>'taskId')::uuid
          else t.id=any(ids) and t.planned_date=(anchor->>'date')::date end)
        and exists (select 1 from jsonb_array_elements(t.activity_changes) c where c->>'facet'='crop' and c->'after'<>'null'::jsonb and (planting is null or c->'after'=planting))
        order by t.activity_order desc limit 1;
      if anchor_activity.id is null or (planting is not null and
        coalesce(anchor_activity.completed_date,anchor_activity.planned_date) is distinct from (anchor->>'date')::date) then
        raise exception 'Review the linked planting' using errcode='40001';
      end if;
      anchor := jsonb_build_object('taskId',anchor_activity.id,'date',coalesce(anchor_activity.completed_date,anchor_activity.planned_date));
    else
      anchor := jsonb_build_object('date',(anchor->>'date')::date);
    end if;
  end if;
  return jsonb_strip_nulls(jsonb_build_object('work',work,'bounds',bounds,'product',
    case when product.id is not null then to_jsonb(product)-'updated_at' end,'total',amount,'anchor',anchor))
    || case when planting is null then '{}'::jsonb else jsonb_build_object('planting',planting) end;
end; $$;

-- Schedules the rows of a request and returns the new activity ids. Each row is
-- { activityType, plannedDate, title, notes?, workRecap?, workItems?, bedId?,
-- areaId? } plus what its type needs: seedbedPlan, sowingBatchId,
-- transplantBatch or transplantCropKey, greenManureSowing, greenManureCut,
-- groundWorkId, groundAnchor, bedPreparation.
create function private.schedule_activities(
  garden public.gardens, p_draft_id uuid, p_version bigint, p_today date, p_base_id uuid, p_base_version bigint,
  p_request_id uuid, p_rows jsonb
) returns uuid[]
language plpgsql set search_path = '' as $$
declare
  latest public.garden_records;
  base jsonb; target jsonb; raw_draft jsonb; item jsonb; changes jsonb; seedbed jsonb; batch jsonb; batch_size integer;
  sowing_batch uuid; seedbed_document jsonb;
  bed jsonb; item_area_number integer; item_bed text; item_area text; item_type text; planned date;
  ids uuid[] := '{}'; new_id uuid;
  cut jsonb; sowing public.garden_activities; material jsonb; target_area jsonb; next_crop_date date;
  crop_key text; is_green_manure_sowing boolean; frozen_work jsonb; area_changes jsonb; preparation jsonb;
begin
  target := private.draft_scene(garden,p_draft_id,p_version);
  select document into raw_draft from public.garden_drafts where id=p_draft_id;
  latest := private.latest_record(garden.id,p_today);
  if latest.id is distinct from p_base_id or coalesce(latest.version,garden.version) is distinct from p_base_version then
    raise exception 'Recorded garden changed; review the schedule again' using errcode='40001';
  end if;
  base := coalesce(latest.scene,private.empty_scene(garden));
  for item in select value from jsonb_array_elements(p_rows) loop
    item_type := item->>'activityType'; item_bed := nullif(item->>'bedId',''); item_area := nullif(item->>'areaId','');
    planned := (item->>'plannedDate')::date;
    if item_type is null or item_type not in ('layout','planting','mulch','care','harvest','other','seedbed_sowing','transplant','apply_product','prepare_ground')
      or planned is null or planned not between date '0001-01-01' and date '9999-12-31'
      or coalesce(length(btrim(item->>'title')),0) not between 1 and 120
      or length(coalesce(item->>'notes',''))>2000 or length(coalesce(item->>'workRecap',''))>4000
      or not private.valid_work_items(coalesce(item->'workItems','[]'))
      or (item_area is not null and item_bed is null)
      or (item_type='seedbed_sowing' and item_bed is not null) then
      raise exception 'Check the activity details' using errcode='22023';
    end if;
    bed := coalesce(private.scene_bed(target,item_bed),private.scene_bed(base,item_bed));
    select n::integer into item_area_number from (
      select value,n from jsonb_array_elements(private.bed_areas(private.scene_bed(target,item_bed)))
        with ordinality a(value,n) where value->>'id'=item_area
      union all
      select value,n from jsonb_array_elements(private.bed_areas(private.scene_bed(base,item_bed)))
        with ordinality a(value,n) where value->>'id'=item_area
    ) areas limit 1;
    if (item_bed is not null and bed is null) or (item_area is not null and item_area_number is null) then
      raise exception 'Choose an existing activity scope' using errcode='22023';
    end if;

    -- Bed preparation that removes, resizes or replaces areas: the caller's
    -- changes must be the ones a review proposes now.
    area_changes := null;
    frozen_work := null;
    if item#>'{bedPreparation,areaChanges}' is not null then
      if item_type<>'prepare_ground' or item_bed is null or
        (item_area is null and (item#>'{bedPreparation,application}' is distinct from 'null'::jsonb or item ? 'groundAnchor')) then
        raise exception 'Choose a bed preparation for the area changes' using errcode='22023';
      end if;
      preparation := coalesce(preparation,private.bed_preparation_proposals(private.draft_proposals(base,target),
        (select coalesce(jsonb_agg(pending),'[]'::jsonb) from public.garden_activities t
          cross join lateral jsonb_array_elements(t.activity_changes) pending
          where t.garden_id=garden.id and t.source_draft_id=p_draft_id and t.status='planned')));
      select p->'changes' into area_changes from jsonb_array_elements(preparation) p
        where p->>'bedId'=item_bed and p->>'preparationAreaChanges'='true';
      if area_changes is null or area_changes is distinct from item#>'{bedPreparation,areaChanges}' then
        raise exception 'Review the bed area changes again' using errcode='40001';
      end if;
      if not private.changes_fit(base,area_changes) then
        raise exception 'Review the affected layout changes together' using errcode='P4511';
      end if;
    end if;

    if item_type in ('apply_product','prepare_ground') then
      if area_changes is null or item_area is not null then
        frozen_work := private.frozen_ground_work(raw_draft,item,garden.id,ids,p_draft_id,base);
      end if;
      if exists (select 1 from public.garden_activities t where t.garden_id=garden.id and t.status in ('planned','completed')
        and t.ground_work_id=(frozen_work#>>'{work,id}')::uuid) then
        raise exception 'This work already has a pending or completed activity' using errcode='P4513';
      end if;
    elsif item ? 'groundWorkId' or item ? 'groundAnchor' or item ? 'bedPreparation' then
      raise exception 'Choose a product or preparation activity' using errcode='22023';
    end if;

    seedbed := item->'seedbedPlan';
    batch := item->'transplantBatch';
    sowing_batch := (item->>'sowingBatchId')::uuid;
    if item ? 'sowingBatchId' and (item_type<>'seedbed_sowing' or sowing_batch is null) then
      raise exception 'Choose a dated seedbed sowing' using errcode='P4502';
    end if;
    cut := item->'greenManureCut';
    sowing := null;
    is_green_manure_sowing := coalesce(item->'greenManureSowing'='true'::jsonb,false);
    if cut is not null then
      -- Cutting green manure: linked to its sowing, it leaves the cuttings as mulch.
      if item_type<>'mulch' or item_area is null or jsonb_typeof(cut)<>'object'
        or coalesce(cut->>'profile','') not in ('autumn','spring') or seedbed is not null then
        raise exception 'Choose a green manure profile and area' using errcode='22023';
      end if;
      next_crop_date := (cut->>'nextCropDate')::date;
      if next_crop_date not between date '0001-01-01' and date '9999-12-31' then
        raise exception 'Check the next crop date' using errcode='22023';
      end if;
      select * into sowing from public.garden_activities t where t.garden_id=garden.id and t.source_draft_id=p_draft_id
        and t.green_manure_sowing and t.bed_id=item_bed and t.area_id=item_area
        and t.status in ('planned','completed') and t.activity_changes#>>'{0,after,purpose}'='green_manure'
        and t.activity_changes#>>'{0,after,sowing,kind}'='mixture'
        and case when cut->>'sowingId' is null then t.id=any(ids) else t.id=(cut->>'sowingId')::uuid end;
      select value into target_area from jsonb_array_elements(private.bed_areas(
        private.scene_bed(target,item_bed))) where value->>'id'=item_area;
      if sowing.id is null or private.area_crop(target_area) is distinct from sowing.activity_changes#>'{0,after}' then
        raise exception 'Choose the linked green manure sowing' using errcode='P4518';
      end if;
      if planned<coalesce(sowing.completed_date,sowing.planned_date) then
        raise exception 'The cut must follow sowing' using errcode='P4519';
      end if;
      if exists (select 1 from public.garden_activities t
        where t.green_manure_sowing_id=sowing.id and t.status in ('planned','completed')) then
        raise exception 'This sowing already has a cutting activity' using errcode='P4513';
      end if;
      select jsonb_build_object('id',m.id,'name',m.name,'notes',m.notes,'version',m.version,
        'categoryId',c.id,'categoryCode',c.code,'estimateMode',m.estimate_mode,'defaultDepthCm',m.default_depth_cm,
        'role',m.role)
        into material
      from public.mulch_types m left join public.mulch_categories c on c.id=m.category_id
      where m.role='green_manure_cuttings';
      if material is null then
        raise exception 'The cuttings material is unavailable' using errcode='P4518';
      end if;
      cut := jsonb_strip_nulls(jsonb_build_object('profile',cut->>'profile','sowingId',sowing.id,
        'nextCropDate',next_crop_date,'material',material));
      changes := private.change('green-manure-cut',item_bed,item_area,null,null);
    else
      changes := coalesce(area_changes,private.scene_changes(base,target,item_type,item_bed,item_area));
    end if;
    if is_green_manure_sowing and (item_type<>'planting' or item_area is null or jsonb_array_length(changes)<>1
      or changes#>>'{0,after,purpose}' is distinct from 'green_manure'
      or changes#>>'{0,after,sowing,kind}' is distinct from 'mixture') then
      raise exception 'Choose a green manure sowing' using errcode='P4518';
    end if;

    if item_type in ('seedbed_sowing','transplant') then
      seedbed_document := raw_draft;
      if sowing_batch is not null then
        if jsonb_typeof(seedbed) is distinct from 'array' or jsonb_array_length(seedbed)<>1 then
          raise exception 'Choose one crop for this sowing date' using errcode='P4502';
        end if;
        -- A dated batch supplies its own seed quantity; the plan is still checked
        -- for crop, destination, whole-number counts and the line total.
        seedbed_document := jsonb_set(raw_draft,'{seedbed}',
          coalesce(raw_draft->'seedbed','{"links":[]}'::jsonb) ||
          jsonb_build_object('manual',jsonb_build_array(jsonb_build_object(
            'plant',seedbed#>'{0,plant}','seeds',seedbed#>'{0,buffer}'))));
      end if;
      if not private.valid_seedbed_plan(seedbed,seedbed_document,item_type,item_bed) or exists (
        select 1 from jsonb_array_elements(seedbed) line cross join lateral jsonb_array_elements(line->'sources') source
          where item_area is not null and source->>'areaId'<>item_area
      ) then raise exception 'Review the seedbed quantities and destinations' using errcode='P4502'; end if;
      if item_type='transplant' then
        select coalesce(jsonb_agg(change order by n),'[]') into changes
        from jsonb_array_elements(changes) with ordinality as c(change,n)
        where exists (select 1 from jsonb_array_elements(seedbed) line
          cross join lateral jsonb_array_elements(line->'sources') source
          where source->>'bedId'=change->>'bed' and source->>'areaId'=change->>'area');
      end if;
      crop_key := item->>'transplantCropKey';
      if item_type='transplant' and batch is null then
        raise exception 'Choose the transplant positions' using errcode='P4525';
      end if;
      if batch is not null then
        if item_type<>'transplant' or item_area is null or jsonb_array_length(seedbed)<>1 or jsonb_array_length(changes)<>1
          or batch->>'cropKey' is distinct from private.seedbed_crop_key(seedbed#>'{0,plant}') then
          raise exception 'Choose one crop and area for the transplant positions' using errcode='P4525';
        end if;
        changes := jsonb_build_array(private.scope_transplant_batch(changes->0,batch,base));
        batch_size := jsonb_array_length(batch->'positions');
        seedbed := jsonb_set(jsonb_set(seedbed,'{0,planned}',to_jsonb(batch_size)),'{0,sources,0,count}',to_jsonb(batch_size));
      elsif crop_key is not null then
        if item_type <> 'transplant' or item_area is null or jsonb_array_length(seedbed) <> 1
          or crop_key is distinct from private.seedbed_crop_key(seedbed#>'{0,plant}') then
          raise exception 'Choose one crop to transplant' using errcode='P4502';
        end if;
        changes := private.scope_transplant_crop(changes, raw_draft, crop_key);
        if exists (
          select 1 from jsonb_array_elements(changes) c
          join public.garden_activities t on t.garden_id=garden.id and t.source_draft_id=p_draft_id
            and t.status='completed' and t.activity_type='transplant'
            and t.bed_id=c->>'bed' and t.area_id=c->>'area'
          cross join lateral jsonb_array_elements(t.activity_changes) completed
          where c->>'facet'='transplant-crop' and c->'before'=c->'after'
            and completed->>'cropKey'=crop_key and completed->'after'=c->'after'
        ) then raise exception 'This crop has already been transplanted' using errcode='P4513'; end if;
      end if;
    elsif seedbed is not null or item ?| array['transplantCropKey','transplantBatch'] then
      raise exception 'Choose a seedbed activity for seedling quantities' using errcode='22023';
    end if;

    if item_type='layout' and changes='[]' then raise exception 'Choose a layout change' using errcode='22023'; end if;
    if item_type='layout' and not private.changes_fit(base,changes) then
      raise exception 'Schedule the affected layout changes together or review the draft geometry' using errcode='P4511';
    end if;
    if exists (select 1 from jsonb_array_elements(changes) c
      where c->>'facet'='crop' and (c->'before') ?| array['pendingTransplantCropKeys','occupiedPlantPositions']
        and private.position_crop(c->'before') = c->'after') then
      raise exception 'Finish transplanting the remaining crops separately' using errcode='P4510';
    end if;
    -- Planned work must not overlap: one pending change per area and facet,
    -- except transplant batches of the same crop on different positions.
    if exists (
      select 1 from public.garden_activities t where t.garden_id=garden.id and t.status='planned' and
        ((changes<>'[]' and exists (select 1 from jsonb_array_elements(changes) c
          cross join lateral jsonb_array_elements(t.activity_changes) pending
          where ((c->>'facet'=pending->>'facet' and
              case c->>'facet'
                when 'transplant-crop' then c->>'cropKey'=pending->>'cropKey' or c->'after' is distinct from pending->'after'
                when 'transplant-positions' then c->'after' is distinct from pending->'after' or c->'bounds' is distinct from pending->'bounds'
                  or exists (select 1 from jsonb_array_elements_text(c#>'{transplantBatch,positions}') p(id)
                    join jsonb_array_elements_text(pending#>'{transplantBatch,positions}') q(id) using (id))
                else true end)
            or (c->>'facet' in ('crop','transplant-crop','transplant-positions') and pending->>'facet' in ('crop','transplant-crop','transplant-positions')
              and c->>'facet'<>pending->>'facet') or
            (c->>'facet' in ('area','prepare-area') and pending->>'facet' in ('area','prepare-area')))
            and c->'bed'=pending->'bed' and c->'area'=pending->'area'))
        or (batch is null and seedbed is not null and t.activity_type=item_type and t.source_draft_id=p_draft_id and t.seedbed_plan=seedbed
          and (item_type<>'seedbed_sowing' or t.planned_date=planned)))
    ) then raise exception 'This work already has a pending activity' using errcode='P4513'; end if;

    new_id := gen_random_uuid();
    insert into public.garden_activities (id,garden_id,bed_id,bed_name,area_id,area_number,activity_type,planned_date,title,notes,
      work_recap,work_items,planned_snapshot,seedbed_plan,activity_changes,source_draft_id,source_draft_version,
      green_manure_sowing,green_manure_cut,green_manure_sowing_id,ground_work,sowing_batch_id,
      created_by,last_request_id,last_request_actor)
    values(new_id,garden.id,item_bed,bed->>'name',item_area,item_area_number,item_type,planned,btrim(item->>'title'),btrim(coalesce(item->>'notes','')),
      btrim(coalesce(item->>'workRecap','')),coalesce(item->'workItems','[]'),target,seedbed,changes,p_draft_id,p_version,
      is_green_manure_sowing,cut,sowing.id,frozen_work,sowing_batch,
      (select auth.uid()),p_request_id,(select auth.uid()));
    ids := array_append(ids,new_id);
  end loop;
  return ids;
end;
$$;

create function public.schedule_garden_activities(
  p_garden_id uuid, p_draft_id uuid, p_version bigint, p_today date, p_base_id uuid, p_base_version bigint,
  p_request_id uuid, p_rows jsonb
) returns setof public.garden_activities
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; receipt public.garden_activity_receipts; hash text; ids uuid[];
begin
  garden := private.lock_garden(p_garden_id);
  if p_draft_id is null or p_request_id is null or p_today is null or p_base_version is null
    or jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) = 0 then
    raise exception 'Choose activities to schedule' using errcode = '22023';
  end if;
  hash := private.request_hash(jsonb_build_array('schedule', p_draft_id, p_version, p_today, p_base_id, p_base_version, p_rows));
  select * into receipt from public.garden_activity_receipts where garden_id = garden.id and request_id = p_request_id;
  if found then
    if receipt.actor_id is distinct from (select auth.uid()) or receipt.request_hash <> hash then
      raise exception 'Request already used' using errcode = '22023';
    end if;
    ids := receipt.activity_ids;
  else
    ids := private.schedule_activities(garden, p_draft_id, p_version, p_today, p_base_id, p_base_version, p_request_id, p_rows);
    insert into public.garden_activity_receipts(garden_id, request_id, actor_id, request_hash, activity_ids)
    values (garden.id, p_request_id, (select auth.uid()), hash, ids);
  end if;
  return query select a.* from public.garden_activities a where a.id = any(ids) order by a.activity_order;
end;
$$;

-- ---------------------------------------------------------------------------
-- Revising and removing planned activities
-- ---------------------------------------------------------------------------

-- Changes the date, wording and checklist of a planned activity, or cancels it.
create function public.revise_garden_activity(
  p_garden_id uuid, p_activity_id uuid, p_expected_version bigint, p_request_id uuid, p_planned_date date,
  p_title text, p_notes text, p_work_recap text, p_work_items jsonb, p_cancel boolean
) returns public.garden_activities
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; existing public.garden_activities; result public.garden_activities; hash text;
begin
  garden := private.lock_garden(p_garden_id);
  if p_activity_id is null or p_request_id is null or p_expected_version is null or p_expected_version < 1 or p_cancel is null
    or p_planned_date is null or p_planned_date not between date '0001-01-01' and date '9999-12-31'
    or p_title is null or length(btrim(p_title)) not between 1 and 120 or length(coalesce(p_notes, '')) > 2000
    or p_work_recap is null or length(p_work_recap) > 4000 or not private.valid_work_items(p_work_items) then
    raise exception 'Check planned activity details' using errcode = '22023';
  end if;
  hash := private.request_hash(jsonb_build_array('revise', p_planned_date, btrim(p_title), btrim(coalesce(p_notes, '')),
    btrim(p_work_recap), p_work_items, p_cancel));
  select * into existing from public.garden_activities where id = p_activity_id and garden_id = garden.id for update;
  if not found then raise exception 'Activity unavailable' using errcode = '42501'; end if;
  if existing.last_request_id = p_request_id and existing.last_request_actor = (select auth.uid()) then
    if existing.last_request_hash = hash then return existing; end if;
    raise exception 'Request already used' using errcode = '22023';
  end if;
  if existing.version <> p_expected_version or existing.status <> 'planned' then
    raise exception 'Activity changed; review again' using errcode = '40001';
  end if;
  update public.garden_activities set planned_date = p_planned_date, title = btrim(p_title),
    notes = btrim(coalesce(p_notes, '')), work_recap = btrim(p_work_recap), work_items = p_work_items,
    status = case when p_cancel then 'cancelled' else 'planned' end,
    version = version + 1, updated_at = clock_timestamp(),
    last_request_id = p_request_id, last_request_actor = (select auth.uid()), last_request_hash = hash
  where id = existing.id returning * into result;
  return result;
end;
$$;

-- Changes the date, positions and seedling source of a planned transplant batch.
create function public.revise_garden_transplant(
  p_garden_id uuid, p_activity_id uuid, p_expected_version bigint, p_request_id uuid, p_planned_date date, p_batch jsonb
) returns public.garden_activities
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; activity public.garden_activities; hash text; base jsonb; change jsonb;
  bed jsonb; area jsonb; current_crop jsonb; batch_size integer;
begin
  garden := private.lock_garden(p_garden_id);
  select * into activity from public.garden_activities where garden_id=garden.id and id=p_activity_id for update;
  if not found then raise exception 'Activity unavailable' using errcode='P0002'; end if;
  if p_request_id is null or p_expected_version is null or p_planned_date is null
    or p_planned_date not between date '0001-01-01' and date '9999-12-31'
    or jsonb_typeof(p_batch) is distinct from 'object' or not (p_batch ? 'seedbedCount')
    or activity.activity_changes#>'{0,transplantBatch}' is null
    or p_batch->>'cropKey' is distinct from activity.activity_changes#>>'{0,transplantBatch,cropKey}' then
    raise exception 'Review the scheduled transplant' using errcode='P4525';
  end if;
  hash := private.request_hash(jsonb_build_array('revise-transplant',p_planned_date,p_batch));
  if activity.last_request_id=p_request_id and activity.last_request_actor=(select auth.uid()) then
    if activity.last_request_hash=hash and activity.status='planned' then return activity; end if;
    raise exception 'Request already used' using errcode='22023';
  end if;
  if activity.status<>'planned' or activity.version<>p_expected_version then
    raise exception 'Activity changed; review again' using errcode='40001';
  end if;
  base := coalesce((private.latest_record(garden.id)).scene,private.empty_scene(garden));
  change := activity.activity_changes->0;
  bed := private.scene_bed(base,activity.bed_id);
  select value into area from jsonb_array_elements(private.bed_areas(bed)) where value->>'id'=activity.area_id;
  current_crop := private.area_crop(area);
  if current_crop is not null and
    (private.bounds(area) is distinct from change#>'{bounds,area}'
      or private.bounds(bed) is distinct from change#>'{bounds,bed}'
      or (private.position_crop(current_crop) is distinct from change->'after'
        and current_crop is distinct from nullif(change->'before','null'))) then
    raise exception 'The affected garden state changed' using errcode='P4510';
  end if;
  change := private.scope_transplant_batch(change,p_batch,base);
  if exists (
    select 1 from public.garden_activities other
    cross join lateral jsonb_array_elements(other.activity_changes) reserved
    where other.garden_id=garden.id and other.status='planned' and other.id<>activity.id
      and reserved->>'bed'=activity.bed_id and reserved->>'area'=activity.area_id
      and reserved->>'facet' in ('crop','transplant-crop','transplant-positions')
      and (reserved->>'facet'<>'transplant-positions' or reserved->'after' is distinct from change->'after'
        or reserved->'bounds' is distinct from change->'bounds'
        or exists (select 1 from jsonb_array_elements_text(reserved#>'{transplantBatch,positions}') p(id)
          join jsonb_array_elements_text(p_batch->'positions') q(id) using (id)))
  ) then raise exception 'This work already has a pending activity' using errcode='P4513'; end if;
  batch_size := jsonb_array_length(p_batch->'positions');
  update public.garden_activities set planned_date=p_planned_date,activity_changes=jsonb_build_array(change),
    seedbed_plan=jsonb_set(jsonb_set(activity.seedbed_plan,'{0,planned}',to_jsonb(batch_size)),'{0,sources,0,count}',to_jsonb(batch_size)),
    version=version+1,updated_at=clock_timestamp(),last_request_id=p_request_id,
    last_request_actor=(select auth.uid()),last_request_hash=hash
  where id=activity.id returning * into activity;
  return activity;
end;
$$;

-- Removes a planned activity so its work shows up in the draft's review again.
create function public.unplan_garden_activity(
  p_garden_id uuid, p_draft_id uuid, p_draft_version bigint, p_activity_id uuid, p_activity_version bigint
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; activity public.garden_activities;
begin
  garden := private.lock_garden(p_garden_id);
  if p_draft_id is null or p_activity_id is null or p_activity_version is null or p_activity_version < 1 then
    raise exception 'Choose a planned draft activity' using errcode = '22023';
  end if;
  perform private.draft_scene(garden, p_draft_id, p_draft_version);
  if private.draft_version_recorded(garden.id, p_draft_id, p_draft_version) then
    raise exception 'This draft version has been recorded' using errcode = 'P4514';
  end if;
  select * into activity from public.garden_activities where id = p_activity_id and garden_id = garden.id for update;
  -- Already gone: a retry after a lost response succeeds.
  if not found then return; end if;
  if activity.source_draft_id is distinct from p_draft_id then
    raise exception 'Activity unavailable in this draft' using errcode = '42501';
  end if;
  if activity.version <> p_activity_version or activity.status <> 'planned' then
    raise exception 'Activity changed; review again' using errcode = '40001';
  end if;
  if exists (select 1 from public.garden_activities cut
    where cut.status = 'planned' and cut.green_manure_sowing_id = activity.id) then
    raise exception 'Unplan the linked cut first' using errcode = 'P4516';
  end if;
  delete from public.garden_activities where id = activity.id;
end;
$$;

-- Whether this version of a draft was recorded as a whole, which settles it.
create function private.draft_version_recorded(p_garden_id uuid, p_draft_id uuid, p_version bigint) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.garden_records
    where garden_id = p_garden_id and source_draft_id = p_draft_id and source_draft_version = p_version
      and kind = 'layout' and planned_date is null and deleted_at is null)
$$;

grant execute on function
  public.review_garden_draft(uuid, uuid, bigint, date),
  public.schedule_garden_activities(uuid, uuid, bigint, date, uuid, bigint, uuid, jsonb),
  public.revise_garden_activity(uuid, uuid, bigint, uuid, date, text, text, text, jsonb, boolean),
  public.revise_garden_transplant(uuid, uuid, bigint, uuid, date, jsonb),
  public.unplan_garden_activity(uuid, uuid, bigint, uuid, bigint)
to authenticated;

commit;
