begin;

alter table public.garden_tasks
  drop constraint garden_tasks_activity_type_check,
  add constraint garden_tasks_activity_type_check check (activity_type in (
    'planting','mulch','care','harvest','other','seedbed_sowing','transplant','seedbed_loss','seedbed_discard'
  )),
  add column seedbed_plan jsonb,
  add constraint garden_tasks_seedbed_plan check (
    (seedbed_plan is not null) = (activity_type in ('seedbed_sowing','transplant'))
    and (seedbed_plan is null or (jsonb_typeof(seedbed_plan) = 'array' and planned_snapshot is not null))
    and (activity_type not in ('seedbed_loss','seedbed_discard') or status = 'completed')
  );

create table public.garden_seedbed_events (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  task_id uuid not null unique references public.garden_tasks(id) on delete cascade,
  layout_event_id uuid unique references public.garden_layout_events(id) on delete cascade,
  event_order bigint generated always as identity unique,
  event_date date not null check (event_date between date '0001-01-01' and date '9999-12-31'),
  kind text not null check (kind in ('seedbed_sowing','transplant','loss','discard')),
  notes text not null check (length(notes) <= 2000),
  changes jsonb not null check (jsonb_typeof(changes) = 'array'),
  deleted_at timestamptz,
  check ((layout_event_id is not null) = (kind = 'transplant'))
);
create index garden_seedbed_events_by_garden on public.garden_seedbed_events(garden_id,event_order);
alter table public.garden_seedbed_events enable row level security;
revoke all on public.garden_seedbed_events from public,anon,authenticated;
grant select on public.garden_seedbed_events to authenticated;
create policy garden_seedbed_events_read on public.garden_seedbed_events for select to authenticated
using (exists (select 1 from public.gardens where id = garden_id));

create function public.myco_seedbed_crop_key(plant jsonb)
returns text language sql immutable set search_path='' as $$
  select (plant->>'id') || coalesce(':' || (plant->>'cultivarId'), '')
$$;

-- Every writer takes the garden lock. Check the full dated running balance so
-- backdated deductions cannot consume stock already used by a later event.
create function public.myco_check_seedbed_balance(p_garden_id uuid)
returns void language plpgsql set search_path='' as $$
begin
  if exists (
    select 1 from (
      select sum(delta) over (partition by crop order by event_date,event_order) as remaining
      from (
        select e.event_date,e.event_order,public.myco_seedbed_crop_key(change->'plant') as crop,
          sum((change->>'sown')::bigint - (change->>'transplanted')::bigint
            - (change->>'lost')::bigint - (change->>'discarded')::bigint) as delta
        from public.garden_seedbed_events e
        cross join lateral jsonb_array_elements(e.changes) change
        where e.garden_id=p_garden_id and e.deleted_at is null
        group by e.event_date,e.event_order,public.myco_seedbed_crop_key(change->'plant')
      ) totals
    ) balances where remaining < 0
  ) then raise exception 'This change exceeds the recorded seedbed balance on that date or a later date' using errcode='P4501'; end if;
end;
$$;

create function public.myco_valid_seedbed_task_plan(entries jsonb, draft jsonb, activity text, scope_bed text)
returns boolean language plpgsql immutable set search_path='' as $$
declare
  line jsonb;
  source jsonb;
  plant jsonb;
  crop text;
  buffer numeric;
  source_count numeric;
  linked numeric;
  seen_lines jsonb := '[]';
  seen_sources jsonb := '[]';
  identity jsonb;
begin
  if jsonb_typeof(entries) is distinct from 'array' then return false; end if;
  if jsonb_array_length(entries) = 0 then return false; end if;
  for line in select value from jsonb_array_elements(entries) loop
    plant := line->'plant';
    if not public.myco_valid_draft_seedbed(jsonb_build_object('links','[]'::jsonb,
      'manual',jsonb_build_array(jsonb_build_object('plant',plant,'seeds',1))))
      or jsonb_typeof(line->'planned') is distinct from 'number'
      or jsonb_typeof(line->'buffer') is distinct from 'number'
      or jsonb_typeof(line->'sources') is distinct from 'array' then return false; end if;
    crop := public.myco_seedbed_crop_key(plant);
    buffer := (line->>'buffer')::numeric;
    if activity = 'seedbed_sowing' then
      if seen_lines @> jsonb_build_array(crop) then return false; end if;
      seen_lines := seen_lines || jsonb_build_array(crop);
      if buffer <> coalesce((
        select (entry->>'seeds')::numeric from jsonb_array_elements(draft#>'{seedbed,manual}') entry
        where public.myco_seedbed_crop_key(entry->'plant') = crop
      ),0) then return false; end if;
    elsif buffer <> 0 or jsonb_array_length(line->'sources') <> 1 then
      return false;
    end if;
    linked := 0;
    for source in select value from jsonb_array_elements(line->'sources') loop
      if jsonb_typeof(source->'bedId') is distinct from 'string' or jsonb_typeof(source->'areaId') is distinct from 'string'
        or jsonb_typeof(source->'bedName') is distinct from 'string'
        or jsonb_typeof(source->'areaNumber') is distinct from 'number'
        or jsonb_typeof(source->'count') is distinct from 'number'
        or (scope_bed is not null and scope_bed <> source->>'bedId') then return false; end if;
      identity := jsonb_build_object('bedId',source->>'bedId','areaId',source->>'areaId','cropKey',crop);
      if not coalesce(draft#>'{seedbed,links}' @> jsonb_build_array(identity),false)
        or seen_sources @> jsonb_build_array(identity) then return false; end if;
      if not exists (
        select 1 from jsonb_array_elements(draft->'beds') bed
        cross join lateral jsonb_array_elements(coalesce(bed#>'{areaPlan,areas}',bed#>'{plantingPlan,areas}')) area
        cross join lateral jsonb_array_elements(case
          when area#>>'{pattern,kind}' = 'single' then jsonb_build_array(area->'pattern')
          when area ? 'pattern' then area#>'{pattern,entries}'
          else jsonb_build_array(area)
        end) entry
        where bed->>'id'=source->>'bedId' and area->>'id'=source->>'areaId'
          and (not (bed ? 'areaPlan') or area->>'kind'='rows')
          and public.myco_seedbed_crop_key(entry->'plant')=crop
      ) then return false; end if;
      source_count := (source->>'count')::numeric;
      if source_count <> trunc(source_count) or source_count not between 1 and 20000 then return false; end if;
      linked := linked + source_count;
      seen_sources := seen_sources || jsonb_build_array(identity);
    end loop;
    if linked + buffer < 1 or (line->>'planned')::numeric <> linked + buffer then return false; end if;
  end loop;
  return true;
end;
$$;

create function public.plan_garden_seedbed_task(
  p_garden_id uuid,p_draft_id uuid,p_draft_version bigint,p_task_id uuid,p_expected_version bigint,p_request_id uuid,
  p_bed_id text,p_activity_type text,p_planned_date date,p_title text,p_notes text,p_work_recap text,p_work_items jsonb,p_seedbed_plan jsonb
) returns public.garden_tasks language plpgsql security definer set search_path='' as $$
declare garden public.gardens; existing public.garden_tasks; result public.garden_tasks; document jsonb; payload jsonb; chosen_bed_name text; draft_document jsonb;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_task_id is null or p_request_id is null or p_draft_version is null or p_draft_version<1
    or p_activity_type is null or p_activity_type not in ('seedbed_sowing','transplant')
    or p_draft_id is null or (p_activity_type='seedbed_sowing' and p_bed_id is not null)
    or p_planned_date is null or p_planned_date not between date '0001-01-01' and date '9999-12-31'
    or p_title is null or length(btrim(p_title)) not between 1 and 120 or length(coalesce(p_notes,''))>2000
    or p_work_recap is null or length(p_work_recap)>4000 or not public.myco_valid_task_work(p_work_items)
    or (p_bed_id is not null and length(btrim(p_bed_id)) not between 1 and 128) then raise exception 'Check draft, date and activity' using errcode='22023'; end if;
  payload := jsonb_build_array('plan-draft',p_draft_id,p_draft_version,p_bed_id,p_activity_type,p_planned_date,btrim(p_title),btrim(coalesce(p_notes,'')),btrim(p_work_recap),p_work_items,p_seedbed_plan);
  select * into existing from public.garden_tasks where id=p_task_id for update;
  if found then
    if existing.garden_id<>garden.id then raise exception 'Task unavailable' using errcode='42501'; end if;
    if existing.last_request_id=p_request_id and existing.last_request_actor=(select auth.uid()) then
      if existing.last_request_payload=payload then return existing; end if;
      raise exception 'Request already used' using errcode='22023';
    end if;
    if p_expected_version is null or existing.version<>p_expected_version or existing.status<>'planned'
      or existing.activity_type<>p_activity_type then raise exception 'Plan changed; review again' using errcode='40001'; end if;
  elsif p_expected_version is not null then raise exception 'Task unavailable' using errcode='P0002'; end if;
  document := public.myco_draft_document(garden,p_draft_id,p_draft_version);
  select d.document into draft_document from public.garden_drafts d where d.id=p_draft_id;
  if not public.myco_valid_seedbed_task_plan(p_seedbed_plan,draft_document,p_activity_type,p_bed_id) then
    raise exception 'Review the seedbed quantities in the saved draft' using errcode='P4502';
  end if;
  if p_bed_id is not null then
    select item->>'name' into chosen_bed_name from jsonb_array_elements(document->'beds') item where item->>'id'=p_bed_id;
    if not found then raise exception 'Choose a bed in this draft' using errcode='22023'; end if;
  end if;
  if existing.id is null then
    insert into public.garden_tasks(id,garden_id,bed_id,bed_name,activity_type,planned_date,title,notes,work_recap,work_items,
      planned_snapshot,seedbed_plan,source_draft_id,planned_source_kind,planned_source_version,created_by,last_request_id,last_request_actor,last_request_payload)
    values(p_task_id,garden.id,p_bed_id,chosen_bed_name,p_activity_type,p_planned_date,btrim(p_title),btrim(coalesce(p_notes,'')),btrim(p_work_recap),p_work_items,
      document,p_seedbed_plan,p_draft_id,'draft',p_draft_version,(select auth.uid()),p_request_id,(select auth.uid()),payload) returning * into result;
  else
    update public.garden_tasks set bed_id=p_bed_id,bed_name=chosen_bed_name,activity_type=p_activity_type,planned_date=p_planned_date,title=btrim(p_title),notes=btrim(coalesce(p_notes,'')),
      work_recap=btrim(p_work_recap),work_items=p_work_items,planned_snapshot=document,seedbed_plan=p_seedbed_plan,source_draft_id=p_draft_id,
      planned_source_kind='draft',planned_source_version=p_draft_version,
      version=version+1,updated_at=clock_timestamp(),last_request_id=p_request_id,last_request_actor=(select auth.uid()),last_request_payload=payload where id=existing.id returning * into result;
  end if;
  return result;
end; $$;

create or replace function public.complete_garden_draft_task(p_garden_id uuid,p_task_id uuid,p_expected_version bigint,p_request_id uuid,p_completed_date date,p_notes text,p_confirmed boolean)
returns public.garden_tasks language plpgsql security definer set search_path='' as $$
declare garden public.gardens; task public.garden_tasks; result public.garden_tasks; recorded public.garden_layout_events; payload jsonb;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_task_id is null or p_request_id is null or p_expected_version is null or p_expected_version<1 or p_confirmed is distinct from true
    or p_completed_date is null or p_completed_date not between date '0001-01-01' and date '9999-12-31'
    or length(coalesce(p_notes,''))>2000 then raise exception 'Review and confirm the planned draft' using errcode='22023'; end if;
  payload := jsonb_build_array('complete-draft',p_completed_date,btrim(coalesce(p_notes,'')));
  select * into task from public.garden_tasks where id=p_task_id and garden_id=garden.id for update;
  if not found then raise exception 'Plan unavailable' using errcode='42501'; end if;
  if task.last_request_id=p_request_id and task.last_request_actor=(select auth.uid()) then
    if task.last_request_payload=payload and task.status='completed' then return task; end if;
    raise exception 'Request already used' using errcode='22023';
  end if;
  if task.version<>p_expected_version or task.status<>'planned' then raise exception 'Plan changed; review again' using errcode='40001'; end if;
  if task.seedbed_plan is not null then
    raise exception 'Review actual seedbed quantities before recording completion' using errcode='P4502';
  end if;
  if task.planned_snapshot is null then raise exception 'Attach a saved draft before recording this legacy task' using errcode='22023'; end if;
  if task.bed_id is not null and not exists(select 1 from jsonb_array_elements(task.planned_snapshot->'beds') b where b->>'id'=task.bed_id) then raise exception 'Planned bed unavailable' using errcode='22023'; end if;
  insert into public.garden_layout_events(id,garden_id,event_date,title,notes,source_version,snapshot,actor_id,event_kind,bed_id,planned_date,last_request_id,source_draft_id,source_draft_version)
    values(gen_random_uuid(),garden.id,p_completed_date,task.title,btrim(coalesce(p_notes,'')),garden.version,task.planned_snapshot,(select auth.uid()),
      case when task.bed_id is null then 'layout' else 'bed' end,task.bed_id,task.planned_date,p_request_id,task.source_draft_id,task.planned_source_version) returning * into recorded;
  update public.garden_tasks set status='completed',completed_date=p_completed_date,completed_notes=btrim(coalesce(p_notes,'')),completion_event_id=recorded.id,
    version=version+1,updated_at=clock_timestamp(),last_request_id=p_request_id,last_request_actor=(select auth.uid()),last_request_payload=payload where id=task.id returning * into result;
  return result;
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
    or p_activity_type is null or p_activity_type not in ('planting','mulch','care','harvest','other','seedbed_sowing','transplant')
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

create function public.complete_garden_seedbed_task(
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

  if not sowing then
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

create function public.record_garden_seedbed_adjustment(
  p_garden_id uuid,p_request_id uuid,p_kind text,p_date date,p_crop_key text,p_count bigint,p_title text,p_notes text
) returns public.garden_tasks language plpgsql security definer set search_path='' as $$
declare garden public.gardens; task public.garden_tasks; plant jsonb; payload jsonb;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_request_id is null or p_kind is null or p_kind not in ('loss','discard')
    or p_date is null or p_date not between date '0001-01-01' and date '9999-12-31'
    or p_count is null or p_count not between 1 and 2147483647 or p_crop_key is null
    or p_title is null or length(btrim(p_title)) not between 1 and 120 or length(coalesce(p_notes,''))>2000 then
    raise exception 'Check the seedbed crop, quantity and date' using errcode='P4502';
  end if;
  payload := jsonb_build_array('seedbed-adjustment',p_kind,p_date,p_crop_key,p_count,btrim(p_title),btrim(coalesce(p_notes,'')));
  select * into task from public.garden_tasks where id=p_request_id for update;
  if found then
    if task.garden_id<>garden.id then raise exception 'Task unavailable' using errcode='42501'; end if;
    if task.last_request_id=p_request_id and task.last_request_actor=(select auth.uid()) and task.last_request_payload=payload then return task; end if;
    raise exception 'Request already used' using errcode='22023';
  end if;
  select change->'plant' into plant from public.garden_seedbed_events e
    cross join lateral jsonb_array_elements(e.changes) change
    where e.garden_id=garden.id and e.deleted_at is null and e.event_date<=p_date
      and public.myco_seedbed_crop_key(change->'plant')=p_crop_key
    order by e.event_date desc,e.event_order desc limit 1;
  if not found then raise exception 'No recorded sowing for this crop by the selected date' using errcode='P4501'; end if;
  insert into public.garden_tasks(id,garden_id,activity_type,planned_date,title,notes,status,completed_date,completed_notes,
    created_by,last_request_id,last_request_actor,last_request_payload)
  values(p_request_id,garden.id,'seedbed_'||p_kind,p_date,btrim(p_title),btrim(coalesce(p_notes,'')),'completed',
    p_date,btrim(coalesce(p_notes,'')),(select auth.uid()),p_request_id,(select auth.uid()),payload) returning * into task;
  insert into public.garden_seedbed_events(id,garden_id,task_id,event_date,kind,notes,changes)
  values(p_request_id,garden.id,task.id,p_date,p_kind,btrim(coalesce(p_notes,'')),jsonb_build_array(jsonb_build_object(
    'plant',plant,'sown',0,'transplanted',0,'lost',case when p_kind='loss' then p_count else 0 end,
    'discarded',case when p_kind='discard' then p_count else 0 end)));
  perform public.myco_check_seedbed_balance(garden.id);
  return task;
end;
$$;

create function public.myco_sync_seedbed_transplant_record()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if old.event_date is not distinct from new.event_date and old.deleted_at is not distinct from new.deleted_at then return new; end if;
  update public.garden_seedbed_events set event_date=new.event_date,deleted_at=new.deleted_at where layout_event_id=new.id;
  if found then perform public.myco_check_seedbed_balance(new.garden_id); end if;
  return new;
end;
$$;
create trigger garden_seedbed_transplant_record after update of event_date,deleted_at on public.garden_layout_events
for each row execute function public.myco_sync_seedbed_transplant_record();

revoke all on function public.myco_seedbed_crop_key(jsonb),public.myco_check_seedbed_balance(uuid),
  public.myco_valid_seedbed_task_plan(jsonb,jsonb,text,text),public.myco_sync_seedbed_transplant_record() from public,anon,authenticated;
revoke all on function public.plan_garden_seedbed_task(uuid,uuid,bigint,uuid,bigint,uuid,text,text,date,text,text,text,jsonb,jsonb),
  public.complete_garden_seedbed_task(uuid,uuid,bigint,uuid,date,text,boolean,jsonb),
  public.record_garden_seedbed_adjustment(uuid,uuid,text,date,text,bigint,text,text) from public,anon,authenticated;
grant execute on function public.plan_garden_seedbed_task(uuid,uuid,bigint,uuid,bigint,uuid,text,text,date,text,text,text,jsonb,jsonb),
  public.complete_garden_seedbed_task(uuid,uuid,bigint,uuid,date,text,boolean,jsonb),
  public.record_garden_seedbed_adjustment(uuid,uuid,text,date,text,bigint,text,text) to authenticated;

notify pgrst, 'reload schema';
commit;
