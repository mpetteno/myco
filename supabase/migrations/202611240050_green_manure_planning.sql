begin;

alter table public.garden_tasks
  add column green_manure_sowing boolean not null default false,
  add column green_manure_cut jsonb;
create unique index garden_tasks_active_green_manure_cut
  on public.garden_tasks ((green_manure_cut->>'sowingId'))
  where green_manure_cut is not null and status in ('planned','completed');

insert into public.mulch_types(id,name,category_id)
select '0aa4fce9-5b3e-45c1-8a4c-a38636dde995','Green manure cuttings',id
from public.mulch_categories where code='organic'
on conflict do nothing;

insert into public.mulch_types_translations(entry_id,locale,fields,source_fields,source_version)
select m.id,'it','{"name":"Sfalcio di sovescio"}',jsonb_build_object('name',m.name,'notes',m.notes),m.version
from public.mulch_types m join public.mulch_categories c on c.id=m.category_id
where c.code='organic' and lower(btrim(m.name))='green manure cuttings'
on conflict do nothing;

-- Derive the conversion from the frozen sowing and the current recorded area.
-- Mulch added since sowing stays under the cuttings.
create function public.myco_green_manure_cut_changes(task public.garden_tasks, scene jsonb, completed_date date)
returns jsonb language plpgsql set search_path='' as $$
declare
  sowing public.garden_tasks; sowing_record public.garden_layout_events;
  sowing_change jsonb; bed jsonb; area jsonb; layers jsonb; bounds jsonb;
begin
  select * into sowing from public.garden_tasks
    where id=(task.green_manure_cut->>'sowingId')::uuid and garden_id=task.garden_id;
  if sowing.status is distinct from 'completed' or completed_date<sowing.completed_date then
    raise exception 'Record the linked sowing first' using errcode='P4515';
  end if;
  select * into sowing_record from public.garden_layout_events where id=sowing.completion_event_id and deleted_at is null;
  if not found or completed_date<sowing_record.event_date then
    raise exception 'The linked sowing record changed' using errcode='P4518';
  end if;
  sowing_change := sowing.activity_changes->0;
  bed := public.myco_activity_bed(scene,task.bed_id);
  select value into area from jsonb_array_elements(public.myco_activity_areas(bed)) where value->>'id'=task.area_id;
  bounds := jsonb_build_object('bed',public.myco_activity_bounds(bed),'area',public.myco_activity_bounds(area));
  if public.myco_activity_crop(area) is distinct from sowing_change->'after'
    or bounds is distinct from sowing_change->'bounds'
    or exists (
      select 1 from public.garden_layout_events h
      where h.garden_id=task.garden_id and h.deleted_at is null
        and (h.event_date,h.event_order)>=(sowing_record.event_date,sowing_record.event_order)
        and not exists (
          select 1 from jsonb_array_elements(public.myco_activity_areas(
            public.myco_activity_bed(h.display_snapshot,task.bed_id))) a
          where a->>'id'=task.area_id and public.myco_activity_crop(a)=sowing_change->'after'
        )
    ) then
    raise exception 'The recorded green manure changed' using errcode='P4518';
  end if;
  layers := area->'mulch';
  if jsonb_array_length(layers)>=8 then
    raise exception 'Make room for another mulch layer' using errcode='P4517';
  end if;
  return public.myco_activity_change('crop',task.bed_id,task.area_id,sowing_change->'after',null,bounds)
    || public.myco_activity_change('mulch',task.bed_id,task.area_id,layers,
      layers || jsonb_build_array(jsonb_build_object('id',task.id,'material',task.green_manure_cut->'material')),bounds);
end; $$;

revoke all on function public.myco_green_manure_cut_changes(public.garden_tasks,jsonb,date) from public,anon,authenticated;

create or replace function public.myco_record_draft_activity(garden public.gardens, task public.garden_tasks,
  completed_date date, notes text, request_id uuid)
returns public.garden_layout_events language plpgsql set search_path='' as $$
declare record_row public.garden_layout_events; scene jsonb; changes jsonb := task.activity_changes;
begin
  if changes = '[]' and task.green_manure_cut is null then return null; end if;
  select * into record_row from public.garden_layout_events
    where garden_id=garden.id and deleted_at is null order by event_date desc,event_order desc limit 1;
  if record_row.event_date > completed_date then
    raise exception 'A newer layout is already recorded' using errcode='P4512';
  end if;
  scene := coalesce(record_row.display_snapshot,public.myco_activity_empty_scene(garden));
  if task.green_manure_cut is not null then
    changes := public.myco_green_manure_cut_changes(task,scene,completed_date);
  end if;
  scene := public.myco_apply_draft_activity(scene,changes);
  insert into public.garden_layout_events(id,garden_id,event_date,title,notes,source_version,snapshot,display_snapshot,
    actor_id,event_kind,bed_id,planned_date,last_request_id,source_draft_id,source_draft_version)
  values(gen_random_uuid(),garden.id,completed_date,task.title,notes,garden.version,scene,scene,(select auth.uid()),
    case when task.bed_id is null then 'layout' else 'bed' end,task.bed_id,task.planned_date,request_id,
    task.source_draft_id,task.planned_source_version) returning * into record_row;
  return record_row;
end; $$;

create or replace function public.review_garden_draft_activities(p_garden_id uuid, p_draft_id uuid, p_version bigint, p_today date)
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
    'proposals',proposals,'greenManurePlanning',true,'related',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,
      'date',planned_date,'type',activity_type,'bedId',t.bed_id,'areaId',t.area_id,'changes',activity_changes,
      'seedbedPlan',seedbed_plan,'status',status,'sourceVersion',planned_source_version,
      'completedDate',completed_date,'greenManureCut',green_manure_cut-'material') order by planned_date,task_order)
      from public.garden_tasks t where t.garden_id=garden.id and t.source_draft_id=p_draft_id
      and (t.status='planned' or (t.status='completed' and (
        t.activity_type='seedbed_sowing' or t.green_manure_cut is not null or t.green_manure_sowing
      )) or (t.status='cancelled' and t.green_manure_cut is not null))),'[]'));
end; $$;

create or replace function public.schedule_garden_draft_activities(p_garden_id uuid, p_draft_id uuid, p_version bigint,
  p_today date, p_base_id uuid, p_base_version bigint, p_request_id uuid, p_rows jsonb)
returns setof public.garden_tasks language plpgsql security definer set search_path='' as $$
declare
  garden public.gardens; latest public.garden_layout_events; receipt public.garden_activity_batches;
  base jsonb; target jsonb; raw_draft jsonb; payload jsonb; item jsonb; changes jsonb; seedbed jsonb;
  bed jsonb; area_number integer; bed_id text; area_id text; activity text; planned date;
  ids uuid[] := '{}'; task_id uuid;
  cut jsonb; sowing public.garden_tasks; material jsonb; target_area jsonb; next_crop_date date;
  is_green_manure_sowing boolean;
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
    cut := item->'greenManureCut';
    is_green_manure_sowing := coalesce(item->'greenManureSowing'='true'::jsonb,false);
    if cut is not null then
      if activity<>'mulch' or area_id is null or jsonb_typeof(cut)<>'object'
        or coalesce(cut->>'profile','') not in ('autumn','spring') or seedbed is not null then
        raise exception 'Choose a green manure profile and area' using errcode='22023';
      end if;
      next_crop_date := (cut->>'nextCropDate')::date;
      if next_crop_date not between date '0001-01-01' and date '9999-12-31' then
        raise exception 'Check the next crop date' using errcode='22023';
      end if;
      select * into sowing from public.garden_tasks t where t.garden_id=garden.id and t.source_draft_id=p_draft_id
        and t.green_manure_sowing and t.bed_id=(item->>'bedId') and t.area_id=(item->>'areaId')
        and t.status in ('planned','completed') and t.activity_changes#>>'{0,after,purpose}'='green_manure'
        and t.activity_changes#>>'{0,after,sowing,kind}'='mixture'
        and case when cut->>'sowingId' is null then t.id=any(ids) else t.id=(cut->>'sowingId')::uuid end;
      select value into target_area from jsonb_array_elements(public.myco_activity_areas(
        public.myco_activity_bed(target,bed_id))) where value->>'id'=area_id;
      if sowing.id is null or public.myco_activity_crop(target_area) is distinct from sowing.activity_changes#>'{0,after}' then
        raise exception 'Choose the linked green manure sowing' using errcode='P4518';
      end if;
      if planned<coalesce(sowing.completed_date,sowing.planned_date) then
        raise exception 'The cut must follow sowing' using errcode='P4519';
      end if;
      if exists (select 1 from public.garden_tasks t
        where t.green_manure_cut->>'sowingId'=sowing.id::text and t.status in ('planned','completed')) then
        raise exception 'This sowing already has a cutting activity' using errcode='P4513';
      end if;
      select jsonb_build_object('id',m.id,'name',m.name,'notes',m.notes,'version',m.version,
        'categoryId',c.id,'categoryCode',c.code) into material
      from public.mulch_types m join public.mulch_categories c on c.id=m.category_id
      where c.code='organic' and (m.id='0aa4fce9-5b3e-45c1-8a4c-a38636dde995' or lower(btrim(m.name))='green manure cuttings')
      order by (m.id='0aa4fce9-5b3e-45c1-8a4c-a38636dde995') desc limit 1;
      if material is null then
        raise exception 'The cuttings material is unavailable' using errcode='P4518';
      end if;
      cut := jsonb_strip_nulls(jsonb_build_object('profile',cut->>'profile','sowingId',sowing.id,
        'nextCropDate',next_crop_date,'material',material));
      changes := public.myco_activity_change('green-manure-cut',bed_id,area_id,null,null);
    else
      changes := public.myco_draft_activity_changes(base,target,activity,bed_id,area_id);
    end if;
    if is_green_manure_sowing and (activity<>'planting' or area_id is null or jsonb_array_length(changes)<>1
      or changes#>>'{0,after,purpose}' is distinct from 'green_manure'
      or changes#>>'{0,after,sowing,kind}' is distinct from 'mixture') then
      raise exception 'Choose a green manure sowing' using errcode='P4518';
    end if;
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
      green_manure_sowing,green_manure_cut,
      created_by,last_request_id,last_request_actor,last_request_payload)
    values(task_id,garden.id,bed_id,bed->>'name',area_id,area_number,activity,planned,btrim(item->>'title'),btrim(coalesce(item->>'notes','')),
      btrim(coalesce(item->>'workRecap','')),coalesce(item->'workItems','[]'),target,seedbed,changes,p_draft_id,'draft',p_version,
      is_green_manure_sowing,cut,
      (select auth.uid()),p_request_id,(select auth.uid()),jsonb_build_array('schedule-draft-activities'));
    ids := array_append(ids,task_id);
  end loop;
  insert into public.garden_activity_batches values(garden.id,p_request_id,(select auth.uid()),payload,ids);
  return query select t.* from public.garden_tasks t where t.id=any(ids) order by t.task_order;
end; $$;

create or replace function public.myco_protect_draft_activity() returns trigger
language plpgsql set search_path='' as $$
declare linked_sowing_date date;
begin
  if old.status='planned' and (new.status='cancelled' or new.planned_date is distinct from old.planned_date)
    and exists (
      select 1 from public.garden_tasks cut where cut.status='planned' and cut.green_manure_cut->>'sowingId'=old.id::text
        and (new.status='cancelled' or cut.planned_date<new.planned_date)
    ) then
    if new.status='cancelled' then
      raise exception 'Cancel the linked cut first' using errcode='P4516';
    end if;
    raise exception 'The cut must follow sowing' using errcode='P4519';
  end if;
  if old.green_manure_cut is not null and new.status='planned' and new.planned_date is distinct from old.planned_date then
    select coalesce(completed_date,planned_date) into linked_sowing_date from public.garden_tasks
      where id=(old.green_manure_cut->>'sowingId')::uuid;
    if new.planned_date<linked_sowing_date then
      raise exception 'The cut must follow sowing' using errcode='P4519';
    end if;
  end if;
  if old.activity_changes is not null and
    (new.activity_type is distinct from old.activity_type or new.bed_id is distinct from old.bed_id
      or new.area_id is distinct from old.area_id or new.planned_snapshot is distinct from old.planned_snapshot
      or new.green_manure_cut is distinct from old.green_manure_cut or new.green_manure_sowing is distinct from old.green_manure_sowing
      or new.seedbed_plan is distinct from old.seedbed_plan or new.activity_changes is distinct from old.activity_changes
      or new.last_request_payload->>0='plan-draft'
      or (old.status='planned' and new.status='completed' and
        new.last_request_payload->>0 not in ('complete-draft-activity','complete-seedbed'))) then
    raise exception 'Review this activity in the draft planner' using errcode='22023';
  end if;
  return new;
end; $$;

create or replace function public.unplan_garden_draft_activity(p_garden_id uuid, p_draft_id uuid,
  p_draft_version bigint, p_task_id uuid, p_task_version bigint)
returns void language plpgsql security definer set search_path='' as $$
declare garden public.gardens; task public.garden_tasks;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_draft_id is null or p_task_id is null or p_task_version is null or p_task_version<1 then
    raise exception 'Choose a planned draft activity' using errcode='22023';
  end if;
  perform public.myco_draft_document(garden,p_draft_id,p_draft_version);
  if exists (select 1 from public.garden_layout_events
    where garden_id=garden.id and source_draft_id=p_draft_id and source_draft_version=p_draft_version
      and event_kind='layout' and planned_date is null and deleted_at is null) then
    raise exception 'This draft version has been recorded' using errcode='P4514';
  end if;
  select * into task from public.garden_tasks where id=p_task_id and garden_id=garden.id for update;
  -- Allow retry if the first request succeeded but its response was lost.
  if not found then return; end if;
  if task.source_draft_id is distinct from p_draft_id then
    raise exception 'Activity unavailable in this draft' using errcode='42501';
  end if;
  if task.version<>p_task_version or task.status<>'planned' then
    raise exception 'Activity changed; review again' using errcode='40001';
  end if;
  if exists (select 1 from public.garden_tasks cut where cut.status='planned' and cut.green_manure_cut->>'sowingId'=task.id::text) then
    raise exception 'Unplan the linked cut first' using errcode='P4516';
  end if;
  delete from public.garden_tasks where id=task.id;
end; $$;

notify pgrst, 'reload schema';
commit;
