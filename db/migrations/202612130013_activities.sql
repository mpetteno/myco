-- Activities: work on the garden, scheduled from a draft and later completed.
--
-- Reviewing a draft compares it with the garden as recorded and proposes the
-- work that leads from one to the other. Scheduling freezes a proposal into an
-- activity: its changes, the draft scene it aims at, and any seedbed
-- quantities. Completing an activity applies its changes to the garden and
-- writes a record (see the completion migration).
--
-- An activity is frozen once scheduled: only its date, title, notes and
-- checklist can be revised. The exceptions are a planned transplant batch,
-- whose positions can be changed, a completed planting, which can be divided into
-- turns (see the completion migration), and the name of a bed and the number of an
-- area, which are only labels (see the bed_names and area_numbers migrations).
--
-- Care and other work can also be added without a draft: it has no scene to aim
-- at and an empty list of changes.
--
-- Its tables are in the garden_tables migration.

-- Two planned transplant batches of one crop into one area cannot share a date.
create function private.check_transplant_date(activity public.garden_activities) returns void
language plpgsql set search_path = '' as $$
begin
  if activity.status = 'planned' and activity.activity_changes#>'{0,transplantBatch}' is not null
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
  divided boolean := old.status = 'completed' and new.status = 'completed' and new.activity_type = 'transplant'
    and old.activity_type in ('planting', 'transplant')
    and new.completed_transplant_positions is distinct from old.completed_transplant_positions;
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

  -- The care an activity carries out is said when it is added.
  if new.care is distinct from old.care then
    raise exception 'The care of an activity stays as it was added' using errcode = '22023';
  end if;

  -- What was scheduled stays as scheduled, but for the names of its beds and the numbers of its areas
  -- (see the bed_names and area_numbers migrations).
  if old.activity_changes is not null and (
    (new.activity_type is distinct from old.activity_type and not divided) or new.bed_id is distinct from old.bed_id
    or new.area_id is distinct from old.area_id
    or private.relabel_scene(new.planned_snapshot, null, null, '')
      is distinct from private.relabel_scene(old.planned_snapshot, null, null, '')
    or new.green_manure_cut is distinct from old.green_manure_cut
    or new.green_manure_sowing is distinct from old.green_manure_sowing
    or ((private.lines_without_labels(new.seedbed_lines)
        is distinct from private.lines_without_labels(old.seedbed_lines)
        or private.relabel_changes(new.activity_changes, null, null, '')
        is distinct from private.relabel_changes(old.activity_changes, null, null, ''))
      and not divided and not coalesce(old.status = 'planned' and new.status = 'planned'
        and old.activity_changes#>'{0,transplantBatch}' is not null
        and new.activity_changes#>'{0,transplantBatch}' is not null, false))) then
    raise exception 'Review this activity in the draft planner' using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger garden_activities_protect before update on public.garden_activities
for each row execute function private.protect_activity();

-- The copy of the draft is checked, and its areas put in the order of the drawing, when it is stored, not when the activity is
-- revised, cancelled or completed, nor when a bed takes a new name, so a stricter check later cannot lock it.
create function private.check_activity_snapshot() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and private.only_bed_names_differ(new.planned_snapshot, old.planned_snapshot) then
    return new;
  end if;
  if new.planned_snapshot is not null and not private.valid_scene(new.planned_snapshot) then
    raise exception 'Check the garden layout' using errcode = '23514';
  end if;
  new.planned_snapshot := private.areas_in_place(new.planned_snapshot);
  return new;
end;
$$;
create trigger garden_activities_valid_snapshot before insert or update of planned_snapshot on public.garden_activities
for each row execute function private.check_activity_snapshot();

-- ---------------------------------------------------------------------------
-- Review: what a draft would change
-- ---------------------------------------------------------------------------

-- Proposed work that turns `base` into `target`. Layout changes are grouped as
-- narrowly as they can be applied on their own: per area, else per bed, and
-- per composter, else the whole garden. Plantings and mulch are proposed per area.
-- An area that goes while it holds plants or mulch is not layout work: clearing
-- its plants and its mulch are proposed instead, and the layout is fitted to the
-- garden without it.
create function private.draft_proposals(base jsonb, target jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  proposals jsonb := '[]'; layout jsonb; scoped jsonb; change jsonb; bed_id text;
  composters jsonb := private.composter_changes(base,target);
  cleared jsonb := private.without_leaving_areas(base,target);
begin
  layout := private.scene_changes(base,target,'layout',null,null);
  if exists (select 1 from jsonb_array_elements(layout) where value->>'facet'='garden') or exists (
    select 1 from jsonb_array_elements(layout) where value->>'facet'='bed' and
      not private.changes_fit(cleared,private.scene_changes(base,target,'layout',value->>'bed',null))
  ) or exists (
    select 1 from jsonb_array_elements(composters) where not private.changes_fit(cleared,jsonb_build_array(value))
  ) then
    proposals := proposals || jsonb_build_array(jsonb_build_object('type','layout','changes',layout));
  else
    for bed_id in select distinct value->>'bed' from jsonb_array_elements(layout)
      where value->>'facet'<>'composter' order by 1 loop
      scoped := private.scene_changes(base,target,'layout',bed_id,null);
      if exists (select 1 from jsonb_array_elements(scoped) where value->>'facet'='bed'
        or not private.changes_fit(cleared,jsonb_build_array(value))) then
        proposals := proposals || jsonb_build_array(jsonb_build_object('type','layout','bedId',bed_id,'changes',scoped));
      else
        for change in select value from jsonb_array_elements(scoped) loop
          proposals := proposals || jsonb_build_array(jsonb_build_object('type','layout','bedId',bed_id,
            'areaId',change->>'area','changes',jsonb_build_array(change)));
        end loop;
      end if;
    end loop;
    for change in select value from jsonb_array_elements(composters) loop
      proposals := proposals || jsonb_build_array(jsonb_build_object('type','composter','changes',jsonb_build_array(change)));
    end loop;
  end if;
  for change in select value from jsonb_array_elements(private.scene_changes(base,target,'planting',null,null)
    || private.scene_changes(base,target,'mulch',null,null)) loop
    proposals := proposals || jsonb_build_array(jsonb_build_object('type',
      case when change->>'facet' in ('crop','plant-removal') then 'planting' else 'mulch' end,
      'bedId',change->>'bed','areaId',change->>'area','changes',jsonb_build_array(change)));
  end loop;
  return proposals;
end;
$$;

-- The garden as recorded up to today, the work that leads from it to the
-- draft, the draft's activities so far and the positions that planned
-- transplants and sowings of one crop have reserved. A review only reads, so it takes no garden lock:
-- scheduling checks the base and the draft version again under the lock.
create function public.review_garden_draft(p_garden_id uuid, p_draft_id uuid, p_version bigint, p_time_zone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; latest public.garden_records; base jsonb; target jsonb; today date;
begin
  garden := private.garden_for(p_garden_id);
  today := private.today_in(p_time_zone);
  target := private.draft_scene(garden, p_draft_id, p_version);
  latest := private.latest_record(garden.id, today);
  base := coalesce(latest.scene, private.empty_scene(garden));
  return jsonb_build_object(
    'base', base, 'baseId', latest.id, 'baseVersion', coalesce(latest.version, garden.version),
    'proposals', private.draft_proposals(base, target),
    'recorded', private.draft_version_recorded(garden.id, p_draft_id, p_version),
    -- Planned work first, then all the work done from the draft, whatever its
    -- version, and the cancelled work that still shapes the plan or is of this version.
    'related', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'date', a.planned_date,
          'type', a.activity_type, 'bedId', a.bed_id, 'areaId', a.area_id, 'changes', a.activity_changes,
          'seedbedLines', a.seedbed_lines, 'status', a.status, 'sourceVersion', a.source_draft_version,
          'completedDate', a.completed_date,
          'amendments', nullif(a.amendments, '[]'), 'completedAmendments', nullif(a.completed_amendments, '[]'),
          'greenManureCut', a.green_manure_cut - 'material')
        || jsonb_strip_nulls(jsonb_build_object('sowingBatchId', a.sowing_batch_id, 'bedName', a.bed_name,
          'areaNumbers', a.area_numbers))
        || case when a.activity_changes#>'{0,transplantBatch}' is null then '{}'::jsonb else
          jsonb_strip_nulls(jsonb_build_object('transplantBatch', a.activity_changes#>'{0,transplantBatch}',
            'completedTransplantPositions', a.completed_transplant_positions,
            'completedTransplantSeedbedCount', a.completed_transplant_seedbed_count)) end
        order by a.status = 'planned' desc, a.planned_date, a.activity_order)
      from public.garden_activities a
      where a.garden_id = garden.id and a.source_draft_id = p_draft_id
        and (a.status <> 'cancelled' or a.source_draft_version = p_version
          or a.green_manure_cut is not null or a.activity_type in ('planting', 'transplant'))
    ), '[]'::jsonb),
    'transplantReservations', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'bedId', a.bed_id, 'areaId', a.area_id, 'changes', a.activity_changes))
      from public.garden_activities a
      where a.garden_id = garden.id and a.status = 'planned'
        and (a.activity_type = 'transplant' or a.activity_changes#>>'{0,facet}' = 'crop-sowing')
    ), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------
-- Materials to spread
-- ---------------------------------------------------------------------------

-- The planner's lines as an activity keeps them: with the numbers of their
-- areas and the ground they cover in the bed of `p_scene`.
create function private.placed_amendments(p_lines jsonb, p_scene jsonb, p_bed_id text) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  bed jsonb := private.scene_bed(p_scene, p_bed_id); line jsonb; areas jsonb; ground jsonb; result jsonb := '[]';
begin
  if coalesce(p_lines, 'null') in ('null', '[]') then return result; end if;
  if not private.valid_amendments(p_lines, false) then
    raise exception 'Check the materials to spread' using errcode = '22023';
  end if;
  if bed is null then raise exception 'Choose an existing activity scope' using errcode = '22023'; end if;
  for line in select value from jsonb_array_elements(p_lines) loop
    select coalesce(jsonb_agg(jsonb_build_object('id', area->>'id', 'number', n) order by n), '[]'),
      coalesce(jsonb_agg(private.bounds(area) || jsonb_build_object('xCm', (bed->>'xCm')::numeric + (area->>'xCm')::numeric,
        'yCm', (bed->>'yCm')::numeric + (area->>'yCm')::numeric) order by n), '[]')
      into areas, ground
    from jsonb_array_elements(private.bed_areas(bed)) with ordinality as a(area, n)
    where line->'areaIds' ? (area->>'id');
    if jsonb_array_length(areas) <> jsonb_array_length(line->'areaIds') then
      raise exception 'Choose an existing activity scope' using errcode = '22023';
    end if;
    result := result || jsonb_build_array((line - 'areaIds') || jsonb_build_object('areas', areas,
      'ground', case when areas = '[]' then jsonb_build_array(private.bounds(bed)) else ground end));
  end loop;
  return result;
end;
$$;

-- Changes the materials to spread of a planned activity, or those spread by one
-- already done, which may have none yet. The lines are the planner's.
create function public.save_garden_amendments(
  p_garden_id uuid, p_activity_id uuid, p_expected_version bigint, p_request_id uuid, p_amendments jsonb
) returns public.garden_activities
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; activity public.garden_activities; hash text; lines jsonb;
begin
  garden := private.lock_garden(p_garden_id);
  if p_activity_id is null or p_request_id is null or p_expected_version is null then
    raise exception 'Check the materials to spread' using errcode = '22023';
  end if;
  select * into activity from public.garden_activities where garden_id = garden.id and id = p_activity_id for update;
  if not found then raise exception 'Activity unavailable' using errcode = 'P0002'; end if;
  hash := private.request_hash(jsonb_build_array('amendments', p_amendments));
  if private.replayed(p_request_id, hash, activity.last_request_id, activity.last_request_actor,
    activity.last_request_hash) then return activity; end if;
  if activity.version <> p_expected_version or activity.status = 'cancelled' then
    raise exception 'Activity changed; review again' using errcode = '40001';
  end if;
  if activity.activity_type not in ('layout', 'care') or activity.bed_id is null then
    raise exception 'Check the materials to spread' using errcode = '22023';
  end if;
  lines := private.placed_amendments(p_amendments, coalesce(activity.planned_snapshot,
    (private.latest_record(garden.id)).scene), activity.bed_id);
  update public.garden_activities set
    amendments = case when status = 'planned' then lines else amendments end,
    completed_amendments = case when status = 'completed' then lines else completed_amendments end,
    version = version + 1, updated_at = now(),
    last_request_id = p_request_id, last_request_actor = (select auth.uid()), last_request_hash = hash
  where id = activity.id returning * into activity;
  return activity;
end;
$$;

-- ---------------------------------------------------------------------------
-- Scheduling
-- ---------------------------------------------------------------------------

-- The positions of the planned layout of an area that hold their plant in `base`. An area where
-- another layout still has plants has to be prepared first.
create function private.positions_taken(change jsonb, base jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  target_crop jsonb := private.position_crop(nullif(change->'after','null'));
  current_area jsonb;
begin
  select value into current_area from jsonb_array_elements(private.bed_areas(private.scene_bed(base,change->>'bed')))
    where value->>'id'=change->>'area';
  -- An area with no plant left is bare ground: another crop can go in it.
  if current_area ? 'occupiedPlantPositions' and
    ((private.position_crop(private.area_crop(current_area)) is distinct from target_crop
        and current_area->'occupiedPlantPositions' <> '[]'::jsonb)
      or private.bounds(current_area) is distinct from change#>'{bounds,area}') then
    raise exception 'Prepare the partially planted area before changing its layout' using errcode='P4510';
  end if;
  return private.occupied_positions(current_area,target_crop);
end;
$$;

-- Turns the crop change of an area into the sowing in place of one of its crops, at every
-- position of it that is still free and that the draft plans a plant at. The other crops of
-- the area are planted by their own work.
create function private.crop_sowing_change(change jsonb, p_crop_key text, base jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  target_crop jsonb := private.position_crop(nullif(change->'after','null'));
  taken jsonb; positions jsonb;
begin
  if target_crop->>'kind' is distinct from 'rows' then
    raise exception 'Choose a crop of this area to sow' using errcode='22023';
  end if;
  taken := private.positions_taken(change,base);
  select jsonb_agg(slot.position_id order by slot.position_id) into positions
    from private.transplant_positions(target_crop || (change#>'{bounds,area}')) slot
    where slot.crop_key=p_crop_key and not taken ? slot.position_id
      and coalesce((change#>'{after,occupiedPlantPositions}') ? slot.position_id, true);
  if positions is null then raise exception 'Choose a crop of this area to sow' using errcode='22023'; end if;
  return change || jsonb_build_object('facet','crop-sowing','after',target_crop,'cropKey',p_crop_key,'positions',positions);
end;
$$;

-- Turns the crop change of a transplant into a batch of positions:
-- { cropKey, positions, seedbedCount, sowingBatchId? }. `seedbedCount`
-- seedlings come from the seedbed and the rest from elsewhere; the stored
-- `source` follows from it.
create function private.scope_transplant_batch(change jsonb, batch jsonb, base jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  positions jsonb := batch->'positions';
  target_crop jsonb := private.position_crop(nullif(change->'after','null'));
  source text;
  home_grown numeric; sowing_id uuid; occupied jsonb; result jsonb;
begin
  if jsonb_typeof(batch->'seedbedCount') is distinct from 'number'
    or jsonb_typeof(positions) is distinct from 'array' then
    raise exception 'Check the number of home-grown seedlings' using errcode='P4525';
  end if;
  home_grown := (batch->>'seedbedCount')::numeric;
  if home_grown<>trunc(home_grown) or home_grown not between 0 and jsonb_array_length(positions) then
    raise exception 'Check the number of home-grown seedlings' using errcode='P4525';
  end if;
  source := case when home_grown>0 then 'seedbed' else 'external' end;
  if coalesce(batch->>'cropKey','')='' or target_crop->>'kind' is distinct from 'rows' then
    raise exception 'Choose transplant positions and a seedling source' using errcode='P4525';
  end if;
  if jsonb_array_length(positions) not between 1 and private.max_plants_per_bed() then
    raise exception 'Choose at least one transplant position' using errcode='P4525';
  end if;
  if (select count(distinct value) from jsonb_array_elements(positions))<>jsonb_array_length(positions)
    or (select count(*) from private.transplant_positions(target_crop || (change#>'{bounds,area}')) slot
      join jsonb_array_elements_text(positions) p(id) on p.id=slot.position_id
      where slot.crop_key=batch->>'cropKey')<>jsonb_array_length(positions)
    -- A draft that leaves places empty plants only the ones it lists.
    or not coalesce((change#>'{after,occupiedPlantPositions}') @> positions, true) then
    raise exception 'Review the transplant positions for this crop' using errcode='P4525';
  end if;
  occupied := private.positions_taken(change,base);
  if exists (select 1 from jsonb_array_elements_text(positions) p(id)
    join jsonb_array_elements_text(occupied) o(id) using (id)) then
    raise exception 'Some transplant positions are already planted' using errcode='P4513';
  end if;
  result := change || jsonb_build_object('facet','transplant-positions','after',target_crop,'cropKey',batch->>'cropKey',
    'transplantBatch',jsonb_build_object('cropKey',batch->>'cropKey','source',source,'positions',positions,
      'seedbedCount',home_grown::integer));
  if batch ? 'sowingBatchId' then
    sowing_id := (batch->>'sowingBatchId')::uuid;
    if sowing_id is null then raise exception 'Choose a seedbed sowing' using errcode='P4502'; end if;
    result := jsonb_set(result,'{transplantBatch,sowingBatchId}',to_jsonb(sowing_id));
  end if;
  return result;
end;
$$;

-- Schedules the rows of a request and returns the new activity ids. Each row is
-- { activityType, plannedDate, title, notes?, workRecap?, workItems?, bedId?,
-- areaId?, amendments? } plus what its type needs: composterId, seedbedLines, sowingBatchId,
-- transplantBatch, greenManureSowing, greenManureCut, or the areaIds of work on several areas
-- of a bed: a mulch they share, the ground of those a layout prepares, or, with `plantRemoval`,
-- the plants that go from them. With `mulchLayer` a mulch lays only that layer, counted from the
-- ground. With `sownCropKey` a planting sows only that crop of its area. With `plantRemoval` it
-- takes out the plants the draft removes from its area, and without it leaves them; of several
-- areas it takes both those and the plants of the areas the draft empties. A row that is refused
-- is named in the error's detail by its place in the request, such as `activity 2`.
create function private.schedule_activities(
  garden public.gardens, p_draft_id uuid, p_version bigint, p_today date, p_seen_record_id uuid, p_seen_record_version bigint,
  p_request_id uuid, p_activities jsonb
) returns uuid[]
language plpgsql set search_path = '' as $$
declare
  latest public.garden_records;
  base jsonb; target jsonb; raw_draft jsonb; item jsonb; changes jsonb; seedbed jsonb; batch jsonb; batch_size integer;
  sowing_batch uuid;
  bed jsonb; item_area_number integer; item_bed text; item_area text; item_composter text;
  item_type text; planned date;
  ids uuid[] := '{}'; new_id uuid;
  cut jsonb; sowing public.garden_activities; material jsonb; target_area jsonb; next_crop_date date;
  is_green_manure_sowing boolean;
  item_position bigint; refusal text;
begin
  target := private.draft_scene(garden,p_draft_id,p_version);
  select document into raw_draft from public.garden_drafts where id=p_draft_id;
  latest := private.seen_record(garden, p_seen_record_id, p_seen_record_version, p_today);
  base := coalesce(latest.scene,private.empty_scene(garden));
  for item, item_position in select value, n from jsonb_array_elements(p_activities) with ordinality a(value, n) loop
    item_type := item->>'activityType'; item_bed := nullif(item->>'bedId',''); item_area := nullif(item->>'areaId','');
    item_composter := nullif(item->>'composterId','');
    planned := (item->>'plannedDate')::date;
    if item_type is null or item_type not in ('layout','composter','planting','mulch','care','harvest','other','seedbed_sowing','transplant')
      or planned is null or planned not between date '0001-01-01' and date '9999-12-31'
      or not private.valid_title(coalesce(item->>'title',''))
      or not private.valid_notes(coalesce(item->>'notes','')) or length(coalesce(item->>'workRecap',''))>4000
      or not private.valid_work_items(coalesce(item->'workItems','[]'))
      or (item_area is not null and item_bed is null)
      or (item_type in ('seedbed_sowing','composter') and item_bed is not null)
      or (item_type='composter') <> (item_composter is not null)
      or (item ? 'areaIds' and (item_type not in ('mulch','layout','planting') or item_bed is null or item_area is not null
        or jsonb_typeof(item->'areaIds')<>'array' or item->'areaIds'='[]'
        or (item_type='planting' and not item ? 'plantRemoval')))
      or (item ? 'mulchLayer' and (item_type<>'mulch' or item ? 'greenManureCut' or not (item ? 'areaIds' or item_area is not null)
        or item->>'mulchLayer' !~ '^[1-8]$'))
      or (item ? 'sownCropKey' and (item_type<>'planting' or item_area is null or jsonb_typeof(item->'sownCropKey')<>'string'))
      or (item ? 'plantRemoval' and (item_type<>'planting' or (item_area is null and not item ? 'areaIds')
        or item ? 'sownCropKey' or item->'plantRemoval'<>'true'::jsonb))
      or (jsonb_typeof(item->'amendments')='array' and item->'amendments'<>'[]'
        and (item_type not in ('layout','care') or item_bed is null)) then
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

    seedbed := item->'seedbedLines';
    batch := item->'transplantBatch';
    sowing_batch := (item->>'sowingBatchId')::uuid;
    if item ? 'sowingBatchId' and (item_type<>'seedbed_sowing' or sowing_batch is null) then
      raise exception 'Choose a dated seedbed sowing' using errcode='P4502';
    end if;
    -- A batch id names one sowing for good: a cancelled sowing keeps it, since a
    -- transplant may still name it.
    if sowing_batch is not null and exists (select 1 from public.garden_activities t
      where t.garden_id=garden.id and t.sowing_batch_id=sowing_batch) then
      raise exception 'This sowing is already planned' using errcode='P4513';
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
      changes := private.single_change('green-manure-cut',item_bed,item_area,null,null);
    else
      changes := private.scene_changes(base,target,item_type,item_bed,item_area,item_composter);
    end if;
    if item ? 'areaIds' then
      -- Of a layout the ground of the areas, of a removal the plants that go, of a mulch all of it.
      select coalesce(jsonb_agg(change order by n),'[]') into changes
      from jsonb_array_elements(changes) with ordinality as c(change,n) where item->'areaIds' ? (change->>'area')
        and case item_type when 'layout' then change->>'facet' in ('area','prepare-area')
          when 'planting' then change->>'facet'='plant-removal'
            or (change->>'facet'='crop' and nullif(change->'after','null') is null)
          else true end;
      -- Every area named still needs the work.
      if jsonb_array_length(changes)<>jsonb_array_length(item->'areaIds') then
        raise exception 'Choose an existing activity scope' using errcode='22023';
      end if;
    end if;
    if item ? 'mulchLayer' then
      if changes='[]' then raise exception 'Choose a mulch layer still to lay' using errcode='22023'; end if;
      select jsonb_agg(private.mulch_layer_change(change,(item->>'mulchLayer')::integer) order by n) into changes
        from jsonb_array_elements(changes) with ordinality as c(change,n);
    end if;
    -- Taking plants out of an area is work of its own, apart from what is planted there.
    if item_type in ('planting','transplant') and not item ? 'areaIds' and (item ? 'plantRemoval'
      or exists (select 1 from jsonb_array_elements(changes) where value->>'facet'='plant-removal')) then
      select coalesce(jsonb_agg(change order by n),'[]') into changes
      from jsonb_array_elements(changes) with ordinality as c(change,n)
      where (change->>'facet'='plant-removal') = (item ? 'plantRemoval');
      if changes='[]' then
        if item ? 'plantRemoval' then
          raise exception 'None of these plants stands any more' using errcode='P4530';
        end if;
        raise exception 'Choose the plants to take out' using errcode='22023';
      end if;
    end if;
    if item ? 'sownCropKey' then
      if changes='[]' then raise exception 'Choose a crop of this area to sow' using errcode='22023'; end if;
      changes := jsonb_build_array(private.crop_sowing_change(changes->0,item->>'sownCropKey',base));
    end if;
    if is_green_manure_sowing and (item_type<>'planting' or item_area is null or jsonb_array_length(changes)<>1
      or changes#>>'{0,after,purpose}' is distinct from 'green_manure'
      or changes#>>'{0,after,sowing,kind}' is distinct from 'mixture') then
      raise exception 'Choose a green manure sowing' using errcode='P4518';
    end if;

    if item_type in ('seedbed_sowing','transplant') then
      if sowing_batch is not null
        and (jsonb_typeof(seedbed) is distinct from 'array' or jsonb_array_length(seedbed)<>1) then
        raise exception 'Choose one crop for this sowing date' using errcode='P4502';
      end if;
      if not private.valid_seedbed_lines(seedbed,raw_draft,item_type,item_bed,sowing_batch is not null) or exists (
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
      if item_type='transplant' and batch is null then
        raise exception 'Choose the transplant positions' using errcode='P4525';
      end if;
      if batch is not null then
        if item_type<>'transplant' or item_area is null or jsonb_array_length(seedbed)<>1 or jsonb_array_length(changes)<>1
          or batch->>'cropKey' is distinct from private.seedbed_crop_key(seedbed#>'{0,crop}') then
          raise exception 'Choose one crop and area for the transplant positions' using errcode='P4525';
        end if;
        changes := jsonb_build_array(private.scope_transplant_batch(changes->0,batch,base));
        batch_size := jsonb_array_length(batch->'positions');
        seedbed := jsonb_set(jsonb_set(seedbed,'{0,planned}',to_jsonb(batch_size)),'{0,sources,0,count}',to_jsonb(batch_size));
      end if;
    elsif seedbed is not null or item ? 'transplantBatch' then
      raise exception 'Choose a seedbed activity for seedling quantities' using errcode='22023';
    end if;

    if item_type in ('layout','composter') and changes='[]' then raise exception 'Choose a layout change' using errcode='22023'; end if;
    if item_type in ('layout','composter') and not private.changes_fit(private.without_leaving_areas(base,target),changes) then
      raise exception 'Schedule the affected layout changes together or review the draft geometry' using errcode='P4511';
    end if;
    if exists (select 1 from jsonb_array_elements(changes) c
      where c->>'facet'='crop' and (c->'before') ? 'occupiedPlantPositions'
        and private.position_crop(c->'before') = c->'after') then
      raise exception 'Finish transplanting the remaining crops separately' using errcode='P4510';
    end if;
    -- Planned work must not overlap: one pending change per composter, or per area and facet,
    -- except plantings of the same layout on different positions, and different layers of the same mulch.
    if exists (
      select 1 from public.garden_activities t where t.garden_id=garden.id and t.status='planned' and
        ((changes<>'[]' and exists (select 1 from jsonb_array_elements(changes) c
          cross join lateral jsonb_array_elements(t.activity_changes) pending
          where ((c->>'facet'=pending->>'facet' and
              case c->>'facet'
                when 'mulch' then not private.layers_apart(c,pending)
                when 'transplant-positions' then false
                when 'crop-sowing' then false
                else true end)
            or (c->>'facet' in ('crop','transplant-positions','crop-sowing','plant-removal')
              and pending->>'facet' in ('crop','transplant-positions','crop-sowing','plant-removal')
              and private.plantings_overlap(c,pending)) or
            (c->>'facet' in ('area','prepare-area') and pending->>'facet' in ('area','prepare-area')))
            and c->'bed'=pending->'bed' and c->'area'=pending->'area'
            and c->'composter' is not distinct from pending->'composter'))
        or (batch is null and seedbed is not null and t.activity_type=item_type and t.source_draft_id=p_draft_id and t.seedbed_lines=seedbed
          and (item_type<>'seedbed_sowing' or t.planned_date=planned)))
    ) then raise exception 'This work already has a pending activity' using errcode='P4513'; end if;

    new_id := gen_random_uuid();
    insert into public.garden_activities (id,garden_id,bed_id,bed_name,area_id,area_number,activity_type,planned_date,title,notes,
      work_recap,work_items,amendments,planned_snapshot,seedbed_lines,activity_changes,source_draft_id,source_draft_version,
      green_manure_sowing,green_manure_cut,green_manure_sowing_id,sowing_batch_id,
      last_request_id,last_request_actor)
    values(new_id,garden.id,item_bed,bed->>'name',item_area,item_area_number,item_type,planned,btrim(item->>'title'),btrim(coalesce(item->>'notes','')),
      btrim(coalesce(item->>'workRecap','')),coalesce(item->'workItems','[]'),
      private.placed_amendments(item->'amendments',target,item_bed),target,seedbed,changes,p_draft_id,p_version,
      is_green_manure_sowing,cut,sowing.id,sowing_batch,
      p_request_id,(select auth.uid()));
    ids := array_append(ids,new_id);
  end loop;
  return ids;
exception when others then
  if item_position is null then raise; end if;
  get stacked diagnostics refusal = message_text;
  raise exception '%', refusal using errcode = sqlstate, detail = format('activity %s', item_position);
end;
$$;

create function public.schedule_garden_activities(
  p_garden_id uuid, p_draft_id uuid, p_version bigint, p_time_zone text, p_seen_record_id uuid, p_seen_record_version bigint,
  p_request_id uuid, p_activities jsonb
) returns setof public.garden_activities
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; receipt public.garden_activity_receipts; hash text; ids uuid[];
begin
  garden := private.lock_garden(p_garden_id);
  if p_draft_id is null or p_request_id is null or p_time_zone is null or p_seen_record_version is null
    or jsonb_typeof(p_activities) is distinct from 'array' or jsonb_array_length(p_activities) = 0 then
    raise exception 'Choose activities to schedule' using errcode = '22023';
  end if;
  hash := private.request_hash(jsonb_build_array('schedule', p_draft_id, p_version, p_seen_record_id, p_seen_record_version, p_activities));
  select * into receipt from public.garden_activity_receipts where garden_id = garden.id and request_id = p_request_id;
  if private.replayed(p_request_id, hash, receipt.request_id, receipt.actor_id, receipt.request_hash) then
    ids := receipt.activity_ids;
  else
    ids := private.schedule_activities(garden, p_draft_id, p_version, private.today_in(p_time_zone), p_seen_record_id,
      p_seen_record_version, p_request_id, p_activities);
    insert into public.garden_activity_receipts(garden_id, request_id, actor_id, request_hash, activity_ids)
    values (garden.id, p_request_id, (select auth.uid()), hash, ids);
  end if;
  return query select a.* from public.garden_activities a where a.id = any(ids) order by a.activity_order;
end;
$$;

-- ---------------------------------------------------------------------------
-- Work without a draft
-- ---------------------------------------------------------------------------

-- Adds care or other work that no draft holds, on the whole garden or on a bed
-- of the garden as last recorded: planned for its day or, with `p_done`, already
-- done on it. It changes nothing in the garden, so work can be done on any past
-- day, also before the latest record. The request id becomes the activity's id.
-- `p_activity` is { activityType, bedId?, plannedDate, title, notes?,
-- workRecap?, workItems?, amendments?, care? }; `p_photo_paths` are for work that is done.
-- `care` is for care on a bed that carries out a care rule of the catalogue: the rule
-- as first written, the crops it is done for and the areas of the bed it is done on.
create function public.add_garden_activity(
  p_garden_id uuid, p_request_id uuid, p_time_zone text, p_activity jsonb, p_done boolean,
  p_photo_paths text[] default '{}'
) returns public.garden_activities
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; result public.garden_activities; bed jsonb; hash text;
  work_type text := p_activity->>'activityType';
  work_bed text := nullif(p_activity->>'bedId', '');
  work_date date := (p_activity->>'plannedDate')::date;
  work_notes text := btrim(coalesce(p_activity->>'notes', ''));
  care_link jsonb := nullif(p_activity->'care', 'null');
  spread jsonb;
begin
  garden := private.lock_garden(p_garden_id);
  if p_request_id is null or p_done is null or work_type is null or work_type not in ('care', 'other')
    or work_date is null or work_date not between date '0001-01-01' and date '9999-12-31'
    or not private.valid_title(coalesce(p_activity->>'title', '')) or not private.valid_notes(work_notes)
    or length(coalesce(p_activity->>'workRecap', '')) > 4000
    or not private.valid_work_items(coalesce(p_activity->'workItems', '[]'))
    or (not p_done and cardinality(p_photo_paths) > 0)
    or (care_link is not null and (work_type <> 'care' or work_bed is null
      or not private.valid_care_link(care_link))) then
    raise exception 'Check the activity details' using errcode = '22023';
  end if;
  hash := private.request_hash(jsonb_build_array('add', p_activity, p_done, p_photo_paths));
  select * into result from public.garden_activities where id = p_request_id for update;
  if found then
    if result.garden_id <> garden.id then raise exception 'Activity unavailable' using errcode = '42501'; end if;
    if private.replayed(p_request_id, hash, result.last_request_id, result.last_request_actor,
      result.last_request_hash) then return result; end if;
    raise exception 'Activity changed' using errcode = '40001';
  end if;
  if p_done then perform private.check_not_future(work_date, p_time_zone); end if;
  bed := private.scene_bed((private.latest_record(garden.id)).scene, work_bed);
  if work_bed is not null and bed is null then
    raise exception 'Choose an existing activity scope' using errcode = '22023';
  end if;
  -- The care is one the catalogue holds, on areas the bed has.
  if care_link is not null and (
    not exists (select 1 from public.care_rules r
      where r.id = (care_link->>'ruleId')::uuid and r.replaces_id is null)
    or exists (select 1 from jsonb_array_elements_text(care_link->'areaIds') chosen(id)
      where not exists (select 1 from jsonb_array_elements(private.bed_areas(bed)) area
        where area->>'id' = chosen.id))) then
    raise exception 'Choose a care of the catalogue and areas of the bed' using errcode = '22023';
  end if;
  spread := private.placed_amendments(p_activity->'amendments', (private.latest_record(garden.id)).scene, work_bed);
  if spread <> '[]' and work_type <> 'care' then
    raise exception 'Check the materials to spread' using errcode = '22023';
  end if;
  insert into public.garden_activities(id, garden_id, bed_id, bed_name, activity_type, planned_date, title, notes,
    work_recap, work_items, amendments, completed_amendments, care, activity_changes, status, completed_date, completed_notes,
    last_request_id, last_request_actor, last_request_hash)
  values (p_request_id, garden.id, work_bed, bed->>'name', work_type, work_date, btrim(p_activity->>'title'), work_notes,
    btrim(coalesce(p_activity->>'workRecap', '')), coalesce(p_activity->'workItems', '[]'),
    spread, case when p_done then spread else '[]' end, care_link, '[]',
    case when p_done then 'completed' else 'planned' end, case when p_done then work_date end,
    case when p_done then work_notes end, p_request_id, (select auth.uid()), hash)
  returning * into result;
  perform private.add_work_photos(garden.id, result.id, null, p_photo_paths);
  return result;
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
    or p_title is null or not private.valid_title(p_title) or not private.valid_notes(coalesce(p_notes, ''))
    or p_work_recap is null or length(p_work_recap) > 4000 or not private.valid_work_items(p_work_items) then
    raise exception 'Check planned activity details' using errcode = '22023';
  end if;
  hash := private.request_hash(jsonb_build_array('revise', p_planned_date, btrim(p_title), btrim(coalesce(p_notes, '')),
    btrim(p_work_recap), p_work_items, p_cancel));
  select * into existing from public.garden_activities where id = p_activity_id and garden_id = garden.id for update;
  if not found then raise exception 'Activity unavailable' using errcode = 'P0002'; end if;
  if private.replayed(p_request_id, hash, existing.last_request_id, existing.last_request_actor,
    existing.last_request_hash) then return existing; end if;
  if existing.version <> p_expected_version or existing.status <> 'planned' then
    raise exception 'Activity changed; review again' using errcode = '40001';
  end if;
  update public.garden_activities set planned_date = p_planned_date, title = btrim(p_title),
    notes = btrim(coalesce(p_notes, '')), work_recap = btrim(p_work_recap), work_items = p_work_items,
    status = case when p_cancel then 'cancelled' else 'planned' end,
    version = version + 1, updated_at = now(),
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
  if private.replayed(p_request_id,hash,activity.last_request_id,activity.last_request_actor,activity.last_request_hash) then
    return activity;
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
      and reserved->>'facet' in ('crop','transplant-positions','crop-sowing')
      and private.plantings_overlap(reserved,change)
  ) then raise exception 'This work already has a pending activity' using errcode='P4513'; end if;
  batch_size := jsonb_array_length(p_batch->'positions');
  update public.garden_activities set planned_date=p_planned_date,activity_changes=jsonb_build_array(change),
    seedbed_lines=jsonb_set(jsonb_set(activity.seedbed_lines,'{0,planned}',to_jsonb(batch_size)),'{0,sources,0,count}',to_jsonb(batch_size)),
    version=version+1,updated_at=now(),last_request_id=p_request_id,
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

-- Saves the planner's rows of a draft whole, for the draft version the planner
-- shows: an open draft at its current version that was not recorded as a whole.
-- `p_expected_version` is the list's version the caller loaded, null when none
-- was saved; the table checks the rows.
create function public.save_garden_draft_activities(
  p_garden_id uuid, p_draft_id uuid, p_draft_version bigint, p_expected_version bigint, p_request_id uuid,
  p_activities jsonb
) returns public.garden_draft_activities
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; existing public.garden_draft_activities; result public.garden_draft_activities;
  request_hash text;
begin
  garden := private.lock_garden(p_garden_id);
  if p_draft_id is null or p_request_id is null or jsonb_typeof(p_activities) is distinct from 'array' then
    raise exception 'Check the planned activities' using errcode = '22023';
  end if;
  request_hash := private.request_hash(jsonb_build_array(p_draft_version, p_activities));
  select * into existing from public.garden_draft_activities
    where draft_id = p_draft_id and garden_id = garden.id for update;
  if found and private.replayed(p_request_id, request_hash, existing.last_request_id, existing.last_request_actor,
    existing.last_request_hash) then return existing; end if;
  perform private.draft_scene(garden, p_draft_id, p_draft_version);
  if private.draft_version_recorded(garden.id, p_draft_id, p_draft_version) then
    raise exception 'This draft version has been recorded' using errcode = 'P4514';
  end if;
  if existing.draft_id is distinct from p_draft_id then
    if p_expected_version is not null then
      raise exception 'Planned activities changed; reload them' using errcode = '40001';
    end if;
    insert into public.garden_draft_activities(draft_id, garden_id, activities,
      last_request_id, last_request_actor, last_request_hash)
    values (p_draft_id, garden.id, p_activities, p_request_id, (select auth.uid()), request_hash)
    returning * into result;
  elsif p_expected_version is distinct from existing.version then
    raise exception 'Planned activities changed; reload them' using errcode = '40001';
  else
    update public.garden_draft_activities set activities = p_activities, version = version + 1,
      last_request_id = p_request_id, last_request_actor = (select auth.uid()), last_request_hash = request_hash
    where draft_id = existing.draft_id returning * into result;
  end if;
  return result;
end;
$$;

grant execute on function
  public.save_garden_amendments(uuid, uuid, bigint, uuid, jsonb),
  public.review_garden_draft(uuid, uuid, bigint, text),
  public.schedule_garden_activities(uuid, uuid, bigint, text, uuid, bigint, uuid, jsonb),
  public.add_garden_activity(uuid, uuid, text, jsonb, boolean, text[]),
  public.revise_garden_activity(uuid, uuid, bigint, uuid, date, text, text, text, jsonb, boolean),
  public.revise_garden_transplant(uuid, uuid, bigint, uuid, date, jsonb),
  public.unplan_garden_activity(uuid, uuid, bigint, uuid, bigint),
  public.save_garden_draft_activities(uuid, uuid, bigint, bigint, uuid, jsonb)
to authenticated;
