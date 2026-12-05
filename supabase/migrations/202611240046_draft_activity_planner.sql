begin;

alter table public.garden_tasks
  add column area_id text,
  add column area_number integer,
  add column activity_changes jsonb,
  drop constraint garden_tasks_activity_type_check,
  add constraint garden_tasks_activity_type_check check (activity_type in (
    'layout','planting','mulch','care','harvest','other','seedbed_sowing','transplant','seedbed_loss','seedbed_discard'
  )),
  add constraint garden_tasks_area_scope check (
    (area_id is null and area_number is null) or
    (area_id is not null and area_number > 0 and bed_id is not null and activity_changes is not null)
  );

-- Prepared areas use the same validated bounds and mulch as planted areas.
create or replace function public.myco_valid_area_plans_v2(beds jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare bed jsonb; area jsonb; normalized jsonb;
begin
  if jsonb_typeof(beds) is distinct from 'array' then return false; end if;
  for bed in select jsonb_array_elements(beds) loop
    normalized := bed;
    if bed#>'{areaPlan,version}' = '2'::jsonb then
      normalized := jsonb_set(bed, '{areaPlan,version}', '1'::jsonb);
      for area in select jsonb_array_elements(bed#>'{areaPlan,areas}') loop
        if area->>'kind' in ('rows','unplanted') and area->>'purpose' <> 'crop' then return false; end if;
        if area->>'kind'='unplanted' and area->'prepared' is distinct from 'true'::jsonb then return false; end if;
      end loop;
    end if;
    if not public.myco_valid_area_plans_v1(jsonb_build_array(normalized)) then return false; end if;
  end loop;
  return true;
end; $$;

create table public.garden_activity_batches (
  garden_id uuid not null references public.gardens(id) on delete cascade,
  request_id uuid not null,
  actor_id uuid references auth.users(id) on delete set null,
  payload jsonb not null,
  task_ids uuid[] not null,
  primary key (garden_id, request_id)
);
alter table public.garden_activity_batches enable row level security;
revoke all on public.garden_activity_batches from public, anon, authenticated;

create function public.myco_activity_bounds(value jsonb) returns jsonb
language sql immutable set search_path='' as $$
  select case when value is not null then jsonb_build_object('xCm',value->'xCm','yCm',value->'yCm',
    'widthCm',value->'widthCm','lengthCm',value->'lengthCm') end
$$;

create function public.myco_activity_bed(document jsonb, id text) returns jsonb
language sql immutable set search_path='' as $$
  select bed from jsonb_array_elements(document->'beds') bed where bed->>'id'=id
$$;

-- Compare legacy and unified plans in the format used for new records. Only beds
-- targeted by completed area work are written in this format.
create function public.myco_activity_areas(bed jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare areas jsonb := '[]'; area jsonb; cover jsonb; chosen_layers jsonb;
begin
  if bed is null then return areas; end if;
  if bed ? 'areaPlan' then
    areas := bed#>'{areaPlan,areas}';
  else
    for area in select value from jsonb_array_elements(bed#>'{plantingPlan,areas}') loop
      select value->'layers' into chosen_layers from jsonb_array_elements(bed#>'{mulchPlan,areas}')
        where public.myco_activity_bounds(value)=public.myco_activity_bounds(area);
      areas := areas || jsonb_build_array(area || jsonb_build_object('kind','rows','purpose','crop',
        'name','','mulch',coalesce(chosen_layers,'[]')));
    end loop;
    for cover in select value from jsonb_array_elements(bed#>'{mulchPlan,areas}') loop
      if not exists (select 1 from jsonb_array_elements(areas) candidate
        where public.myco_activity_bounds(candidate)=public.myco_activity_bounds(cover)) then
        areas := areas || jsonb_build_array((cover-'layers') || jsonb_build_object(
          'kind','unplanted','purpose','crop','mulch',cover->'layers'));
      end if;
    end loop;
  end if;
  select coalesce(jsonb_agg(case when value->>'kind'='rows' and not value ? 'pattern'
    then (value - array['plant','plantSpacingCm']) || jsonb_build_object('pattern',
      jsonb_build_object('kind','single','plant',value->'plant','plantSpacingCm',value->'plantSpacingCm'),
      'rowDirection',coalesce(value->'rowDirection','"length"'),'rowCount',coalesce(value->'rowCount','null'))
    when value->>'kind'='unplanted' then value || '{"prepared":true}'::jsonb
    else value end order by n),'[]')
    into areas from jsonb_array_elements(areas) with ordinality as a(value,n);
  return areas;
end; $$;

create function public.myco_activity_crop(area jsonb) returns jsonb
language sql immutable set search_path='' as $$
  select case when area->>'kind' in ('rows','broadcast') then area -
    array['id','name','xCm','yCm','widthCm','lengthCm','mulch','prepared'] end
$$;

create function public.myco_activity_clear_crop(area jsonb) returns jsonb
language sql immutable set search_path='' as $$
  select (area - array(select jsonb_object_keys(public.myco_activity_crop(area))))
    || jsonb_build_object('kind','unplanted','purpose','crop','prepared',true)
$$;

create function public.myco_activity_change(facet text, bed_id text, area_id text, old_value jsonb, new_value jsonb, bounds jsonb default null)
returns jsonb language sql immutable set search_path='' as $$
  select jsonb_build_array(jsonb_build_object('facet',facet,'bed',bed_id,'area',area_id,
    'before',old_value,'after',new_value,'bounds',bounds))
$$;

create function public.myco_draft_activity_changes(base jsonb, target jsonb, activity text, scope_bed text, scope_area text)
returns jsonb language plpgsql immutable set search_path='' as $$
declare
  changes jsonb := '[]';
  bed_id text; area_id text;
  old_bed jsonb; new_bed jsonb; old_areas jsonb; new_areas jsonb;
  old_area jsonb; new_area jsonb; old_value jsonb; new_value jsonb; clear_crop boolean;
  plan_keys text[] := array['areaPlan','plantingPlan','mulchPlan'];
begin
  if activity not in ('layout','planting','mulch','transplant') then return changes; end if;
  if activity='layout' and scope_bed is null and base->'dimensions' is distinct from target->'dimensions' then
    changes := changes || public.myco_activity_change('garden',null,null,base->'dimensions',target->'dimensions');
  end if;
  for bed_id in
    select id from (select value->>'id' as id from jsonb_array_elements(base->'beds')
      union select value->>'id' from jsonb_array_elements(target->'beds')) beds
    where scope_bed is null or id=scope_bed order by id
  loop
    old_bed := public.myco_activity_bed(base,bed_id);
    new_bed := public.myco_activity_bed(target,bed_id);
    if activity='layout' and scope_area is null and (old_bed-plan_keys) is distinct from (new_bed-plan_keys) then
      changes := changes || public.myco_activity_change('bed',bed_id,null,
        case when new_bed is null then old_bed else old_bed-plan_keys end,new_bed-plan_keys);
    end if;
    if new_bed is null then continue; end if;
    old_areas := public.myco_activity_areas(old_bed);
    new_areas := public.myco_activity_areas(new_bed);
    for area_id in
      select id from (select value->>'id' as id from jsonb_array_elements(old_areas)
        union select value->>'id' from jsonb_array_elements(new_areas)) areas
      where scope_area is null or id=scope_area order by id
    loop
      select value into old_area from jsonb_array_elements(old_areas) where value->>'id'=area_id;
      select value into new_area from jsonb_array_elements(new_areas) where value->>'id'=area_id;
      clear_crop := coalesce(old_area->>'kind'='rows' and new_area is not null
        and (old_area->'widthCm',old_area->'lengthCm') is distinct from (new_area->'widthCm',new_area->'lengthCm')
        and public.myco_pattern_row_candidates(old_area || public.myco_activity_bounds(new_area)) <= 0,false);
      if activity='layout' then
        old_value := case when new_area is null or clear_crop then old_area else public.myco_activity_bounds(old_area) end;
        new_value := public.myco_activity_bounds(new_area);
        if old_value is distinct from new_value then
          changes := changes || public.myco_activity_change(case when clear_crop then 'prepare-area' else 'area' end,bed_id,area_id,old_value,new_value);
        end if;
      elsif new_area is not null then
        if activity='mulch' then
          old_value := coalesce(old_area->'mulch','[]'); new_value := coalesce(new_area->'mulch','[]');
        else
          old_value := case when not clear_crop then public.myco_activity_crop(old_area) end; new_value := public.myco_activity_crop(new_area);
        end if;
        if old_value is distinct from new_value or activity='transplant' then
          changes := changes || public.myco_activity_change(
            case when activity='mulch' then 'mulch' else 'crop' end,bed_id,area_id,old_value,new_value,
            jsonb_build_object('area',public.myco_activity_bounds(new_area),'bed',public.myco_activity_bounds(new_bed)));
        end if;
      end if;
    end loop;
  end loop;
  return changes;
end; $$;

create function public.myco_activity_replace(items jsonb, id text, replacement jsonb) returns jsonb
language sql immutable set search_path='' as $$
  select coalesce(jsonb_agg(value order by n),'[]') || case
    when replacement is not null and not coalesce(bool_or(found),false) then jsonb_build_array(replacement) else '[]' end
  from (select case when value->>'id'=id then replacement else value end as value, n, value->>'id'=id as found
    from jsonb_array_elements(items) with ordinality as a(value,n)) entries
  where value is not null
$$;

create function public.myco_apply_draft_activity(scene jsonb, changes jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare
  change jsonb; facet text; bed_id text; area_id text;
  old_value jsonb; new_value jsonb; current_value jsonb;
  bed jsonb; areas jsonb; area jsonb;
  plan_keys text[] := array['areaPlan','plantingPlan','mulchPlan'];
begin
  for change in select value from jsonb_array_elements(changes) loop
    facet := change->>'facet'; bed_id := change->>'bed'; area_id := change->>'area';
    old_value := nullif(change->'before','null'); new_value := nullif(change->'after','null');
    bed := public.myco_activity_bed(scene,bed_id);
    if facet='garden' then
      current_value := scene->'dimensions';
    elsif facet='bed' then
      current_value := case when new_value is null then bed else bed-plan_keys end;
    else
      if bed is null then raise exception 'Record the bed preparation first' using errcode='P4510'; end if;
      areas := public.myco_activity_areas(bed);
      select value into area from jsonb_array_elements(areas) where value->>'id'=area_id;
      if facet in ('area','prepare-area') then
        current_value := case when new_value is null or facet='prepare-area' then area else public.myco_activity_bounds(area) end;
      else
        if public.myco_activity_bounds(area) is distinct from change#>'{bounds,area}'
          or public.myco_activity_bounds(bed) is distinct from change#>'{bounds,bed}' then
          raise exception 'Record the required area layout first' using errcode='P4510';
        end if;
        current_value := case when facet='mulch' then area->'mulch' else public.myco_activity_crop(area) end;
      end if;
    end if;
    if current_value is distinct from old_value then
      raise exception 'The affected garden state changed' using errcode='P4510';
    end if;
    if facet='garden' then
      scene := jsonb_set(scene,'{dimensions}',new_value);
      continue;
    elsif facet='bed' then
      bed := case when new_value is not null then coalesce(bed,'{}') || new_value end;
    else
      if facet in ('area','prepare-area') then
        if facet='prepare-area' then area := public.myco_activity_clear_crop(area); end if;
        area := case when new_value is not null then coalesce(area,jsonb_build_object(
          'id',area_id,'kind','unplanted','name','','purpose','crop','mulch','[]'::jsonb,'prepared',true)) || new_value end;
      elsif facet='mulch' then
        area := jsonb_set(area,'{mulch}',new_value);
      else
        area := public.myco_activity_clear_crop(area);
        if new_value is not null then area := (area-'prepared') || new_value; end if;
      end if;
      bed := (bed-plan_keys) || jsonb_build_object('areaPlan',jsonb_build_object(
        'version',6,'respectAreaSpacing',false,'areas',public.myco_activity_replace(areas,area_id,area)));
    end if;
    scene := jsonb_set(scene,'{beds}',public.myco_activity_replace(scene->'beds',bed_id,bed));
  end loop;
  if not public.myco_valid_history_document(scene) then
    raise exception 'The work would create an invalid garden layout' using errcode='P4511';
  end if;
  return scene;
end; $$;

create function public.myco_activity_layout_fits(scene jsonb, changes jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
begin
  perform public.myco_apply_draft_activity(scene,changes);
  return true;
exception when sqlstate 'P4510' or sqlstate 'P4511' then return false;
end; $$;

create function public.myco_activity_empty_scene(garden public.gardens) returns jsonb
language sql immutable set search_path='' as $$
  select jsonb_build_object('name',garden.name,'dimensions',
    jsonb_build_object('widthCm',garden.width_cm,'lengthCm',garden.length_cm),'beds','[]'::jsonb)
$$;

create function public.myco_record_draft_activity(garden public.gardens, task public.garden_tasks,
  completed_date date, notes text, request_id uuid)
returns public.garden_layout_events language plpgsql set search_path='' as $$
declare record_row public.garden_layout_events; scene jsonb;
begin
  if task.activity_changes = '[]' then return null; end if;
  select * into record_row from public.garden_layout_events
    where garden_id=garden.id and deleted_at is null order by event_date desc,event_order desc limit 1;
  if record_row.event_date > completed_date then
    raise exception 'A newer layout is already recorded' using errcode='P4512';
  end if;
  scene := public.myco_apply_draft_activity(coalesce(record_row.display_snapshot,
    public.myco_activity_empty_scene(garden)),task.activity_changes);
  insert into public.garden_layout_events(id,garden_id,event_date,title,notes,source_version,snapshot,display_snapshot,
    actor_id,event_kind,bed_id,planned_date,last_request_id,source_draft_id,source_draft_version)
  values(gen_random_uuid(),garden.id,completed_date,task.title,notes,garden.version,scene,scene,(select auth.uid()),
    case when task.bed_id is null then 'layout' else 'bed' end,task.bed_id,task.planned_date,request_id,
    task.source_draft_id,task.planned_source_version) returning * into record_row;
  return record_row;
end; $$;

create function public.review_garden_draft_activities(p_garden_id uuid, p_draft_id uuid, p_version bigint, p_today date)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  garden public.gardens; latest public.garden_layout_events; base jsonb; target jsonb;
  proposals jsonb := '[]'; layout jsonb; scoped jsonb; change jsonb; bed_id text; area_id text;
begin
  garden := public.myco_activity_garden(p_garden_id);
  target := public.myco_draft_document(garden,p_draft_id,p_version);
  select * into latest from public.garden_layout_events where garden_id=garden.id and deleted_at is null
    and event_date<=p_today order by event_date desc,event_order desc limit 1;
  base := coalesce(latest.display_snapshot,public.myco_activity_empty_scene(garden));
  layout := public.myco_draft_activity_changes(base,target,'layout',null,null);
  if exists (select 1 from jsonb_array_elements(layout) where value->>'facet'='garden') or exists (
    select 1 from jsonb_array_elements(layout) where value->>'facet'='bed' and
      not public.myco_activity_layout_fits(base,public.myco_draft_activity_changes(base,target,'layout',value->>'bed',null))
  ) then
    proposals := proposals || jsonb_build_array(jsonb_build_object('type','layout','changes',layout));
  else
    for bed_id in select distinct value->>'bed' from jsonb_array_elements(layout) order by 1 loop
      scoped := public.myco_draft_activity_changes(base,target,'layout',bed_id,null);
      if exists (select 1 from jsonb_array_elements(scoped) where value->>'facet'='bed'
        or not public.myco_activity_layout_fits(base,jsonb_build_array(value))) then
        proposals := proposals || jsonb_build_array(jsonb_build_object('type','layout','bedId',bed_id,'changes',scoped));
      else
        for change in select value from jsonb_array_elements(scoped) loop
          proposals := proposals || jsonb_build_array(jsonb_build_object('type','layout','bedId',bed_id,
            'areaId',change->>'area','changes',jsonb_build_array(change)));
        end loop;
      end if;
    end loop;
  end if;
  for change in select value from jsonb_array_elements(public.myco_draft_activity_changes(base,target,'planting',null,null)
    || public.myco_draft_activity_changes(base,target,'mulch',null,null)) loop
    area_id := change->>'area';
    proposals := proposals || jsonb_build_array(jsonb_build_object('type',
      case when change->>'facet'='crop' then 'planting' else 'mulch' end,
      'bedId',change->>'bed','areaId',area_id,'changes',jsonb_build_array(change)));
  end loop;
  return jsonb_build_object('base',base,'baseId',latest.id,'baseVersion',coalesce(latest.version,garden.version),
    'proposals',proposals,'related',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,
      'date',planned_date,'type',activity_type,'bedId',t.bed_id,'areaId',t.area_id,'changes',activity_changes,
      'seedbedPlan',seedbed_plan,'status',status,'sourceVersion',planned_source_version) order by planned_date,task_order)
      from public.garden_tasks t where garden_id=garden.id and (status='planned' or
      (status='completed' and activity_type='seedbed_sowing')) and source_draft_id=p_draft_id),'[]'));
end; $$;

create function public.schedule_garden_draft_activities(p_garden_id uuid, p_draft_id uuid, p_version bigint,
  p_today date, p_base_id uuid, p_base_version bigint, p_request_id uuid, p_rows jsonb)
returns setof public.garden_tasks language plpgsql security definer set search_path='' as $$
declare
  garden public.gardens; latest public.garden_layout_events; receipt public.garden_activity_batches;
  base jsonb; target jsonb; raw_draft jsonb; payload jsonb; item jsonb; changes jsonb; seedbed jsonb;
  bed jsonb; area_number integer; bed_id text; area_id text; activity text; planned date;
  ids uuid[] := '{}'; task_id uuid;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_draft_id is null or p_request_id is null or p_today is null or p_base_version is null
    or jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows)=0 then
    raise exception 'Choose activities to schedule' using errcode='22023';
  end if;
  payload := jsonb_build_array(p_draft_id,p_version,p_today,p_base_id,p_base_version,p_rows);
  select * into receipt from public.garden_activity_batches where garden_id=garden.id and request_id=p_request_id;
  if found then
    if receipt.actor_id is distinct from (select auth.uid()) or receipt.payload is distinct from payload then
      raise exception 'Request already used' using errcode='22023';
    end if;
    return query select t.* from public.garden_tasks t where t.id=any(receipt.task_ids) order by t.task_order;
    return;
  end if;
  target := public.myco_draft_document(garden,p_draft_id,p_version);
  select document into raw_draft from public.garden_drafts where id=p_draft_id;
  select * into latest from public.garden_layout_events where garden_id=garden.id and deleted_at is null
    and event_date<=p_today order by event_date desc,event_order desc limit 1;
  if latest.id is distinct from p_base_id or coalesce(latest.version,garden.version) is distinct from p_base_version then
    raise exception 'Recorded garden changed; review the schedule again' using errcode='40001';
  end if;
  base := coalesce(latest.display_snapshot,public.myco_activity_empty_scene(garden));
  for item in select value from jsonb_array_elements(p_rows) loop
    activity := item->>'activityType'; bed_id := nullif(item->>'bedId',''); area_id := nullif(item->>'areaId','');
    planned := (item->>'plannedDate')::date;
    if activity is null or activity not in ('layout','planting','mulch','care','harvest','other','seedbed_sowing','transplant')
      or planned is null or planned not between date '0001-01-01' and date '9999-12-31'
      or coalesce(length(btrim(item->>'title')),0) not between 1 and 120
      or length(coalesce(item->>'notes',''))>2000 or length(coalesce(item->>'workRecap',''))>4000
      or not public.myco_valid_task_work(coalesce(item->'workItems','[]'))
      or (area_id is not null and bed_id is null)
      or (activity='seedbed_sowing' and bed_id is not null) then
      raise exception 'Check the activity details' using errcode='22023';
    end if;
    bed := coalesce(public.myco_activity_bed(target,bed_id),public.myco_activity_bed(base,bed_id));
    select n::integer into area_number from (
      select value,n from jsonb_array_elements(public.myco_activity_areas(public.myco_activity_bed(target,bed_id)))
        with ordinality a(value,n) where value->>'id'=area_id
      union all
      select value,n from jsonb_array_elements(public.myco_activity_areas(public.myco_activity_bed(base,bed_id)))
        with ordinality a(value,n) where value->>'id'=area_id
    ) areas limit 1;
    if (bed_id is not null and bed is null) or (area_id is not null and area_number is null) then
      raise exception 'Choose an existing activity scope' using errcode='22023';
    end if;
    seedbed := item->'seedbedPlan';
    changes := public.myco_draft_activity_changes(base,target,activity,bed_id,area_id);
    if activity in ('seedbed_sowing','transplant') then
      if not public.myco_valid_seedbed_task_plan(seedbed,raw_draft,activity,bed_id) or exists (
        select 1 from jsonb_array_elements(seedbed) line cross join lateral jsonb_array_elements(line->'sources') source
          where area_id is not null and source->>'areaId'<>area_id
      ) then raise exception 'Review the seedbed quantities and destinations' using errcode='P4502'; end if;
      if activity='transplant' then
        select coalesce(jsonb_agg(change order by n),'[]') into changes
        from jsonb_array_elements(changes) with ordinality as c(change,n)
        where exists (select 1 from jsonb_array_elements(seedbed) line
          cross join lateral jsonb_array_elements(line->'sources') source
          where source->>'bedId'=change->>'bed' and source->>'areaId'=change->>'area');
      end if;
    elsif seedbed is not null then
      raise exception 'Choose a seedbed activity for seedling quantities' using errcode='22023';
    end if;
    if activity='layout' and changes='[]' then raise exception 'Choose a layout change' using errcode='22023'; end if;
    if activity='layout' and not public.myco_activity_layout_fits(base,changes) then
      raise exception 'Schedule the affected layout changes together or review the draft geometry' using errcode='P4511';
    end if;
    if exists (
      select 1 from public.garden_tasks t where t.garden_id=garden.id and t.status='planned' and
        ((changes<>'[]' and exists (select 1 from jsonb_array_elements(changes) c
          cross join lateral jsonb_array_elements(t.activity_changes) pending
          where (c->>'facet'=pending->>'facet' or
            (c->>'facet' in ('area','prepare-area') and pending->>'facet' in ('area','prepare-area')))
            and c->'bed'=pending->'bed' and c->'area'=pending->'area'))
        or (seedbed is not null and t.activity_type=activity and t.source_draft_id=p_draft_id and t.seedbed_plan=seedbed))
    ) then raise exception 'This work already has a pending activity' using errcode='P4513'; end if;
    task_id := gen_random_uuid();
    insert into public.garden_tasks (id,garden_id,bed_id,bed_name,area_id,area_number,activity_type,planned_date,title,notes,
      work_recap,work_items,planned_snapshot,seedbed_plan,activity_changes,source_draft_id,planned_source_kind,planned_source_version,
      created_by,last_request_id,last_request_actor,last_request_payload)
    values(task_id,garden.id,bed_id,bed->>'name',area_id,area_number,activity,planned,btrim(item->>'title'),btrim(coalesce(item->>'notes','')),
      btrim(coalesce(item->>'workRecap','')),coalesce(item->'workItems','[]'),target,seedbed,changes,p_draft_id,'draft',p_version,
      (select auth.uid()),p_request_id,(select auth.uid()),jsonb_build_array('schedule-draft-activities'));
    ids := array_append(ids,task_id);
  end loop;
  insert into public.garden_activity_batches values(garden.id,p_request_id,(select auth.uid()),payload,ids);
  return query select t.* from public.garden_tasks t where t.id=any(ids) order by t.task_order;
end; $$;

-- Existing clients may still edit metadata or cancel. Older planning and
-- completion endpoints cannot replace the frozen work or apply a whole draft.
create function public.myco_protect_draft_activity() returns trigger
language plpgsql set search_path='' as $$
begin
  if old.activity_changes is not null and
    (new.activity_type is distinct from old.activity_type or new.bed_id is distinct from old.bed_id
      or new.area_id is distinct from old.area_id or new.planned_snapshot is distinct from old.planned_snapshot
      or new.seedbed_plan is distinct from old.seedbed_plan or new.activity_changes is distinct from old.activity_changes
      or new.last_request_payload->>0='plan-draft'
      or (old.status='planned' and new.status='completed' and
        new.last_request_payload->>0 not in ('complete-draft-activity','complete-seedbed'))) then
    raise exception 'Review this activity in the draft planner' using errcode='22023';
  end if;
  return new;
end; $$;

create trigger garden_tasks_protect_draft_activity before update on public.garden_tasks
for each row execute function public.myco_protect_draft_activity();

create function public.complete_garden_draft_activity(p_garden_id uuid,p_task_id uuid,p_expected_version bigint,
  p_request_id uuid,p_completed_date date,p_notes text,p_confirmed boolean)
returns public.garden_tasks language plpgsql security definer set search_path='' as $$
declare garden public.gardens; task public.garden_tasks; recorded public.garden_layout_events; payload jsonb;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_request_id is null or p_expected_version is null or p_completed_date is null
    or p_completed_date not between date '0001-01-01' and date '9999-12-31'
    or length(coalesce(p_notes,''))>2000 or p_confirmed is distinct from true then
    raise exception 'Review and confirm the completed work' using errcode='22023';
  end if;
  select * into task from public.garden_tasks where garden_id=garden.id and id=p_task_id for update;
  if not found then raise exception 'Activity unavailable' using errcode='P0002'; end if;
  if task.activity_changes is null or task.seedbed_plan is not null then
    raise exception 'Open the matching activity completion form' using errcode='22023';
  end if;
  payload := jsonb_build_array('complete-draft-activity',p_completed_date,btrim(coalesce(p_notes,'')));
  if task.last_request_id=p_request_id and task.last_request_actor=(select auth.uid()) then
    if task.last_request_payload=payload and task.status='completed' then return task; end if;
    raise exception 'Request already used' using errcode='22023';
  end if;
  if task.version<>p_expected_version or task.status<>'planned' then
    raise exception 'Activity changed; review again' using errcode='40001';
  end if;
  recorded := public.myco_record_draft_activity(garden,task,p_completed_date,btrim(coalesce(p_notes,'')),p_request_id);
  update public.garden_tasks set status='completed',completed_date=p_completed_date,completed_notes=btrim(coalesce(p_notes,'')),
    completion_event_id=recorded.id,version=version+1,updated_at=clock_timestamp(),
    last_request_id=p_request_id,last_request_actor=(select auth.uid()),last_request_payload=payload
  where id=task.id returning * into task;
  return task;
end; $$;

create or replace function public.revise_garden_draft_task(p_garden_id uuid,p_task_id uuid,p_expected_version bigint,p_request_id uuid,
  p_planned_date date,p_title text,p_notes text,p_activity_type text,p_work_recap text,p_work_items jsonb,p_cancel boolean)
returns public.garden_tasks language plpgsql security definer set search_path='' as $$
declare garden public.gardens; existing public.garden_tasks; result public.garden_tasks; payload jsonb;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_task_id is null or p_request_id is null or p_expected_version is null or p_expected_version<1 or p_cancel is null
    or p_planned_date is null or p_planned_date not between date '0001-01-01' and date '9999-12-31'
    or p_title is null or length(btrim(p_title)) not between 1 and 120 or length(coalesce(p_notes,''))>2000
    or p_activity_type is null or p_activity_type not in ('planting','mulch','care','harvest','other','seedbed_sowing','transplant','layout')
    or p_work_recap is null or length(p_work_recap)>4000 or not public.myco_valid_task_work(p_work_items) then raise exception 'Check planned activity details' using errcode='22023'; end if;
  payload := jsonb_build_array('revise-plan',p_planned_date,btrim(p_title),btrim(coalesce(p_notes,'')),p_activity_type,btrim(p_work_recap),p_work_items,p_cancel);
  select * into existing from public.garden_tasks where id=p_task_id and garden_id=garden.id for update;
  if not found then raise exception 'Plan unavailable' using errcode='42501'; end if;
  if existing.last_request_id=p_request_id and existing.last_request_actor=(select auth.uid()) then
    if existing.last_request_payload=payload then return existing; end if;
    raise exception 'Request already used' using errcode='22023';
  end if;
  if existing.version<>p_expected_version or existing.status<>'planned' then raise exception 'Plan changed; review again' using errcode='40001'; end if;
  if (existing.seedbed_plan is not null or p_activity_type in ('seedbed_sowing','transplant'))
    and existing.activity_type<>p_activity_type then
    raise exception 'Schedule a new seedbed activity from a draft' using errcode='P4502';
  end if;
  update public.garden_tasks set planned_date=p_planned_date,title=btrim(p_title),notes=btrim(coalesce(p_notes,'')),activity_type=p_activity_type,
    work_recap=btrim(p_work_recap),work_items=p_work_items,status=case when p_cancel then 'cancelled' else 'planned' end,
    version=version+1,updated_at=clock_timestamp(),last_request_id=p_request_id,last_request_actor=(select auth.uid()),last_request_payload=payload
    where id=existing.id returning * into result;
  return result;
end; $$;

create or replace function public.complete_garden_seedbed_task(
  p_garden_id uuid,p_task_id uuid,p_expected_version bigint,p_request_id uuid,
  p_completed_date date,p_notes text,p_confirmed boolean,p_actual jsonb
) returns public.garden_tasks language plpgsql security definer set search_path='' as $$
declare
  garden public.gardens;
  task public.garden_tasks;
  result public.garden_tasks;
  recorded public.garden_layout_events;
  payload jsonb;
  line jsonb;
  actual jsonb;
  field text;
  index_no integer;
  quantity numeric;
  confirmed_total numeric := 0;
  sowing boolean;
  changes jsonb := '[]';
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_task_id is null or p_request_id is null or p_expected_version is null or p_expected_version<1
    or p_confirmed is distinct from true or p_completed_date is null
    or p_completed_date not between date '0001-01-01' and date '9999-12-31'
    or length(coalesce(p_notes,''))>2000 or jsonb_typeof(p_actual) is distinct from 'array' then
    raise exception 'Check the completed date and actual seedbed quantities' using errcode='P4502';
  end if;
  payload := jsonb_build_array('complete-seedbed',p_completed_date,btrim(coalesce(p_notes,'')),p_actual);
  select * into task from public.garden_tasks where id=p_task_id and garden_id=garden.id for update;
  if not found then raise exception 'Plan unavailable' using errcode='42501'; end if;
  if task.last_request_id=p_request_id and task.last_request_actor=(select auth.uid()) then
    if task.last_request_payload=payload and task.status='completed' then return task; end if;
    raise exception 'Request already used' using errcode='22023';
  end if;
  if task.version<>p_expected_version or task.status<>'planned' then
    raise exception 'Plan changed; review again' using errcode='40001';
  end if;
  if task.seedbed_plan is null or jsonb_array_length(task.seedbed_plan)<>jsonb_array_length(p_actual) then
    raise exception 'Review the frozen seedbed plan' using errcode='P4502';
  end if;
  sowing := task.activity_type='seedbed_sowing';
  for line,index_no in select value,(ordinality-1)::integer from jsonb_array_elements(task.seedbed_plan) with ordinality loop
    actual := p_actual->index_no;
    foreach field in array array['actual','lost','discarded'] loop
      if jsonb_typeof(actual->field) is distinct from 'number' then
        raise exception 'Enter whole seedbed quantities' using errcode='P4502';
      end if;
      quantity := (actual->>field)::numeric;
      if quantity<>trunc(quantity) or quantity not between 0 and 2147483647 then
        raise exception 'Enter whole seedbed quantities' using errcode='P4502';
      end if;
    end loop;
    if sowing and ((actual->>'lost')::numeric<>0 or (actual->>'discarded')::numeric<>0) then
      raise exception 'Record losses or discards separately from sowing' using errcode='P4502';
    end if;
    confirmed_total := confirmed_total + (actual->>'actual')::numeric;
    changes := changes || jsonb_build_array(jsonb_build_object('plant',line->'plant',
      'sown',case when sowing then actual->'actual' else '0'::jsonb end,
      'transplanted',case when sowing then '0'::jsonb else actual->'actual' end,
      'lost',actual->'lost','discarded',actual->'discarded')
      || case when sowing then '{}'::jsonb else jsonb_build_object('area',line#>'{sources,0}') end);
  end loop;
  if confirmed_total = 0 then raise exception 'Enter a positive actual quantity' using errcode='P4502'; end if;

  if not sowing and task.activity_changes is not null then
    recorded := public.myco_record_draft_activity(garden,task,p_completed_date,btrim(coalesce(p_notes,'')),p_request_id);
  elsif not sowing then
    insert into public.garden_layout_events(id,garden_id,event_date,title,notes,source_version,snapshot,actor_id,event_kind,bed_id,
      planned_date,last_request_id,source_draft_id,source_draft_version)
    values(gen_random_uuid(),garden.id,p_completed_date,task.title,btrim(coalesce(p_notes,'')),garden.version,task.planned_snapshot,
      (select auth.uid()),case when task.bed_id is null then 'layout' else 'bed' end,task.bed_id,
      task.planned_date,p_request_id,task.source_draft_id,task.planned_source_version) returning * into recorded;
  end if;
  insert into public.garden_seedbed_events(id,garden_id,task_id,layout_event_id,event_date,kind,notes,changes)
  values(p_request_id,garden.id,task.id,recorded.id,p_completed_date,task.activity_type,btrim(coalesce(p_notes,'')),changes);
  perform public.myco_check_seedbed_balance(garden.id);
  update public.garden_tasks set status='completed',completed_date=p_completed_date,completed_notes=btrim(coalesce(p_notes,'')),
    completion_event_id=recorded.id,version=version+1,updated_at=clock_timestamp(),last_request_id=p_request_id,
    last_request_actor=(select auth.uid()),last_request_payload=payload where id=task.id returning * into result;
  return result;
end;
$$;

revoke all on function
  public.myco_activity_bounds(jsonb),public.myco_activity_bed(jsonb,text),public.myco_activity_areas(jsonb),
  public.myco_activity_crop(jsonb),public.myco_activity_clear_crop(jsonb),public.myco_activity_change(text,text,text,jsonb,jsonb,jsonb),
  public.myco_draft_activity_changes(jsonb,jsonb,text,text,text),public.myco_activity_replace(jsonb,text,jsonb),
  public.myco_apply_draft_activity(jsonb,jsonb),public.myco_activity_layout_fits(jsonb,jsonb),
  public.myco_activity_empty_scene(public.gardens),
  public.myco_record_draft_activity(public.gardens,public.garden_tasks,date,text,uuid),
  public.myco_protect_draft_activity(),
  public.review_garden_draft_activities(uuid,uuid,bigint,date),
  public.schedule_garden_draft_activities(uuid,uuid,bigint,date,uuid,bigint,uuid,jsonb),
  public.complete_garden_draft_activity(uuid,uuid,bigint,uuid,date,text,boolean)
from public,anon,authenticated;
grant execute on function
  public.review_garden_draft_activities(uuid,uuid,bigint,date),
  public.schedule_garden_draft_activities(uuid,uuid,bigint,date,uuid,bigint,uuid,jsonb),
  public.complete_garden_draft_activity(uuid,uuid,bigint,uuid,date,text,boolean)
to authenticated;

notify pgrst, 'reload schema';
commit;
