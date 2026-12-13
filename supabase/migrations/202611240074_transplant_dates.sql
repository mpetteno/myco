begin;

alter table public.garden_tasks add column completed_transplant_seedbed_count integer
  check (completed_transplant_seedbed_count >= 0);

alter function public.myco_scope_transplant_positions(jsonb,jsonb,jsonb) rename to myco_scope_before_transplant_sources;

create function public.myco_scope_transplant_positions(change jsonb, batch jsonb, base jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare normalized jsonb; home_grown numeric;
begin
  if not (batch ? 'seedbedCount') then
    return public.myco_scope_before_transplant_sources(change,batch,base);
  end if;
  if jsonb_typeof(batch->'seedbedCount') is distinct from 'number'
    or jsonb_typeof(batch->'positions') is distinct from 'array' then
    raise exception 'Check the number of home-grown seedlings' using errcode='P4525';
  end if;
  home_grown := (batch->>'seedbedCount')::numeric;
  if home_grown<>trunc(home_grown) or home_grown not between 0 and jsonb_array_length(batch->'positions') then
    raise exception 'Check the number of home-grown seedlings' using errcode='P4525';
  end if;
  normalized := public.myco_scope_before_transplant_sources(change,
    batch || jsonb_build_object('source',case when home_grown>0 then 'seedbed' else 'external' end),base);
  return jsonb_set(normalized,'{transplantBatch,seedbedCount}',to_jsonb(home_grown::integer));
end; $$;

create function public.myco_check_transplant_date(task public.garden_tasks) returns void
language plpgsql set search_path='' as $$
begin
  if exists (select 1 from public.garden_tasks other
    where other.garden_id=task.garden_id and other.id<>task.id and other.status='planned'
      and other.source_draft_id=task.source_draft_id and other.planned_date=task.planned_date
      and other.bed_id=task.bed_id and other.area_id=task.area_id
      and other.activity_changes#>>'{0,transplantBatch,cropKey}'=task.activity_changes#>>'{0,transplantBatch,cropKey}') then
    raise exception 'Edit the transplant already scheduled for this date' using errcode='P4526';
  end if;
end; $$;

create function public.myco_check_new_transplant_date() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.status='planned' and new.activity_changes#>'{0,transplantBatch,seedbedCount}' is not null then
    perform public.myco_check_transplant_date(new);
  end if;
  return new;
end; $$;

create trigger garden_tasks_new_transplant_date before insert on public.garden_tasks
for each row execute function public.myco_check_new_transplant_date();

create function public.revise_garden_transplant_batch(p_garden_id uuid,p_task_id uuid,p_expected_version bigint,
  p_request_id uuid,p_planned_date date,p_batch jsonb)
returns public.garden_tasks language plpgsql security definer set search_path='' as $$
declare garden public.gardens; task public.garden_tasks; payload jsonb; base jsonb; change jsonb;
  bed jsonb; area jsonb; current_crop jsonb; batch_size integer;
begin
  garden := public.myco_activity_garden(p_garden_id);
  select * into task from public.garden_tasks where garden_id=garden.id and id=p_task_id for update;
  if not found then raise exception 'Activity unavailable' using errcode='P0002'; end if;
  if p_request_id is null or p_expected_version is null or p_planned_date is null
    or p_planned_date not between date '0001-01-01' and date '9999-12-31'
    or jsonb_typeof(p_batch) is distinct from 'object' or not (p_batch ? 'seedbedCount')
    or task.activity_changes#>'{0,transplantBatch}' is null
    or p_batch->>'cropKey' is distinct from task.activity_changes#>>'{0,transplantBatch,cropKey}' then
    raise exception 'Review the scheduled transplant' using errcode='P4525';
  end if;
  payload := jsonb_build_array('revise-transplant-batch',p_planned_date,p_batch);
  if task.last_request_id=p_request_id and task.last_request_actor=(select auth.uid()) then
    if task.last_request_payload=payload and task.status='planned' then return task; end if;
    raise exception 'Request already used' using errcode='22023';
  end if;
  if task.status<>'planned' or task.version<>p_expected_version then
    raise exception 'Plan changed; review again' using errcode='40001';
  end if;
  select display_snapshot into base from public.garden_layout_events
    where garden_id=garden.id and deleted_at is null order by event_date desc,event_order desc limit 1;
  base := coalesce(base,public.myco_activity_empty_scene(garden));
  change := task.activity_changes->0;
  bed := public.myco_activity_bed(base,task.bed_id);
  select value into area from jsonb_array_elements(public.myco_activity_areas(bed)) where value->>'id'=task.area_id;
  current_crop := public.myco_activity_crop(area);
  if current_crop is not null and
    (public.myco_activity_bounds(area) is distinct from change#>'{bounds,area}'
      or public.myco_activity_bounds(bed) is distinct from change#>'{bounds,bed}'
      or (public.myco_position_crop(current_crop) is distinct from change->'after'
        and current_crop is distinct from nullif(change->'before','null'))) then
    raise exception 'The affected garden state changed' using errcode='P4510';
  end if;
  change := public.myco_scope_transplant_positions(change,p_batch,base);
  if exists (
    select 1 from public.garden_tasks other
    cross join lateral jsonb_array_elements(other.activity_changes) reserved
    where other.garden_id=garden.id and other.status='planned' and other.id<>task.id
      and reserved->>'bed'=task.bed_id and reserved->>'area'=task.area_id
      and reserved->>'facet' in ('crop','transplant-crop','transplant-positions')
      and (reserved->>'facet'<>'transplant-positions' or reserved->'after' is distinct from change->'after'
        or reserved->'bounds' is distinct from change->'bounds'
        or exists (select 1 from jsonb_array_elements_text(reserved#>'{transplantBatch,positions}') p(id)
          join jsonb_array_elements_text(p_batch->'positions') q(id) using (id)))
  ) then raise exception 'This work already has a pending activity' using errcode='P4513'; end if;
  batch_size := jsonb_array_length(p_batch->'positions');
  update public.garden_tasks set planned_date=p_planned_date,activity_changes=jsonb_build_array(change),
    seedbed_plan=jsonb_set(jsonb_set(task.seedbed_plan,'{0,planned}',to_jsonb(batch_size)),'{0,sources,0,count}',to_jsonb(batch_size)),
    version=version+1,updated_at=clock_timestamp(),last_request_id=p_request_id,
    last_request_actor=(select auth.uid()),last_request_payload=payload
  where id=task.id returning * into task;
  return task;
end; $$;

create or replace function public.complete_garden_seedbed_task(
  p_garden_id uuid,p_task_id uuid,p_expected_version bigint,p_request_id uuid,
  p_completed_date date,p_notes text,p_confirmed boolean,p_actual jsonb
) returns public.garden_tasks language plpgsql security definer set search_path='' as $$
declare
  garden public.gardens; task public.garden_tasks; recorded public.garden_layout_events;
  batch jsonb; actual jsonb; completed jsonb; payload jsonb; line jsonb; field text; quantity numeric; home_grown numeric; planned_home_grown integer;
begin
  garden := public.myco_activity_garden(p_garden_id);
  select * into task from public.garden_tasks where id=p_task_id and garden_id=garden.id for update;
  batch := task.activity_changes#>'{0,transplantBatch}';
  if batch is null then
    return public.myco_complete_seedbed_before_transplant_positions(
      p_garden_id,p_task_id,p_expected_version,p_request_id,p_completed_date,p_notes,p_confirmed,p_actual);
  end if;
  if p_request_id is null or p_expected_version is null or p_expected_version<1
    or p_confirmed is distinct from true or p_completed_date is null
    or p_completed_date not between date '0001-01-01' and date '9999-12-31'
    or length(coalesce(p_notes,''))>2000 or jsonb_typeof(p_actual) is distinct from 'array' then
    raise exception 'Check the completed date and transplant positions' using errcode='P4525';
  end if;
  payload := jsonb_build_array('complete-seedbed',p_completed_date,btrim(coalesce(p_notes,'')),p_actual);
  if task.last_request_id=p_request_id and task.last_request_actor=(select auth.uid()) then
    if task.last_request_payload=payload and task.status='completed' then return task; end if;
    raise exception 'Request already used' using errcode='22023';
  end if;
  if task.version<>p_expected_version or task.status<>'planned' then
    raise exception 'Plan changed; review again' using errcode='40001';
  end if;
  actual := p_actual->0;
  completed := actual->'positions';
  if jsonb_array_length(p_actual)<>1 or jsonb_typeof(completed) is distinct from 'array' then
    raise exception 'Choose the positions you actually transplanted' using errcode='P4525';
  end if;
  if jsonb_array_length(completed)=0 or not (batch->'positions' @> completed)
    or (select count(distinct value) from jsonb_array_elements(completed))<>jsonb_array_length(completed)
    or actual->'actual' is distinct from to_jsonb(jsonb_array_length(completed)) then
    raise exception 'Review the actual transplant positions for this batch' using errcode='P4525';
  end if;
  planned_home_grown := coalesce((batch->>'seedbedCount')::integer,
    case when batch->>'source'='seedbed' then jsonb_array_length(batch->'positions') else 0 end);
  if actual ? 'seedbedCount' then
    if jsonb_typeof(actual->'seedbedCount') is distinct from 'number' then
      raise exception 'Confirm the number of home-grown seedlings' using errcode='P4525';
    end if;
    home_grown := (actual->>'seedbedCount')::numeric;
  elsif not (batch ? 'seedbedCount') or planned_home_grown in (0,jsonb_array_length(batch->'positions')) then
    home_grown := case when planned_home_grown > 0 then jsonb_array_length(completed) else 0 end;
  else
    raise exception 'Confirm the number of home-grown seedlings' using errcode='P4525';
  end if;
  if home_grown<>trunc(home_grown) or home_grown not between 0 and jsonb_array_length(completed) then
    raise exception 'Check the number of home-grown seedlings' using errcode='P4525';
  end if;
  foreach field in array array['lost','discarded'] loop
    if jsonb_typeof(actual->field) is distinct from 'number' then
      raise exception 'Enter whole seedbed quantities' using errcode='P4502';
    end if;
    quantity := (actual->>field)::numeric;
    if quantity<>trunc(quantity) or quantity not between 0 and 2147483647
      or (planned_home_grown=0 and home_grown=0 and quantity<>0) then
      raise exception 'Enter whole seedbed quantities for seedbed stock' using errcode='P4502';
    end if;
  end loop;

  task.activity_changes := jsonb_set(task.activity_changes,'{0,completedPositions}',completed,true);
  recorded := public.myco_record_draft_activity(garden,task,p_completed_date,btrim(coalesce(p_notes,'')),p_request_id);
  if home_grown>0 or (actual->>'lost')::numeric>0 or (actual->>'discarded')::numeric>0 then
    line := task.seedbed_plan->0;
    insert into public.garden_seedbed_events(id,garden_id,task_id,layout_event_id,event_date,kind,notes,changes)
    values(p_request_id,garden.id,task.id,recorded.id,p_completed_date,'transplant',btrim(coalesce(p_notes,'')),
      jsonb_build_array(jsonb_build_object('plant',line->'plant','sown',0,'transplanted',home_grown::integer,
        'lost',actual->'lost','discarded',actual->'discarded','area',line#>'{sources,0}')));
    perform public.myco_check_seedbed_balance(garden.id);
  end if;
  update public.garden_tasks set status='completed',completed_date=p_completed_date,completed_notes=btrim(coalesce(p_notes,'')),
    completion_event_id=recorded.id,completed_transplant_positions=completed,completed_transplant_seedbed_count=home_grown::integer,version=version+1,updated_at=clock_timestamp(),
    last_request_id=p_request_id,last_request_actor=(select auth.uid()),last_request_payload=payload
  where id=task.id returning * into task;
  return task;
end; $$;

create or replace function public.review_garden_draft_activities(p_garden_id uuid,p_draft_id uuid,p_version bigint,p_today date)
returns jsonb language sql security definer set search_path='' as $$
  with reviewed as (
    select public.myco_review_before_transplant_positions(p_garden_id,p_draft_id,p_version,p_today) as info
  )
  select jsonb_set(info,'{related}',coalesce((
    select jsonb_agg(case when t.activity_changes#>'{0,transplantBatch}' is not null then
      entry || jsonb_strip_nulls(jsonb_build_object('transplantBatch',t.activity_changes#>'{0,transplantBatch}',
        'completedTransplantPositions',t.completed_transplant_positions,
        'completedTransplantSeedbedCount',t.completed_transplant_seedbed_count))
      else entry end order by ord)
    from jsonb_array_elements(info->'related') with ordinality as r(entry,ord)
    left join public.garden_tasks t on t.id=(entry->>'id')::uuid and t.garden_id=p_garden_id
  ),'[]')) || jsonb_build_object('transplantPositions',true,'multiDateTransplants',true,
    'transplantReservations',coalesce((
      select jsonb_agg(jsonb_build_object('id',t.id,'bedId',t.bed_id,'areaId',t.area_id,'changes',t.activity_changes))
      from public.garden_tasks t where t.garden_id=p_garden_id and t.status='planned' and t.activity_type='transplant'
    ),'[]'))
  from reviewed
$$;

create or replace function public.myco_protect_draft_activity() returns trigger
language plpgsql set search_path='' as $$
declare linked_sowing_date date;
begin
  if new.status='planned' and new.activity_changes#>'{0,transplantBatch,seedbedCount}' is not null
    and new.planned_date is distinct from old.planned_date then
    perform public.myco_check_transplant_date(new);
  end if;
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
  if old.ground_work is not null and (
    new.ground_work is distinct from old.ground_work or
    (old.status='planned' and new.status='completed' and new.last_request_payload->>0 is distinct from 'complete-ground-work')
  ) then raise exception 'Use the ground work completion form' using errcode='22023'; end if;
  if old.activity_changes is not null and
    (new.activity_type is distinct from old.activity_type or new.bed_id is distinct from old.bed_id
      or new.area_id is distinct from old.area_id or new.planned_snapshot is distinct from old.planned_snapshot
      or new.green_manure_cut is distinct from old.green_manure_cut or new.green_manure_sowing is distinct from old.green_manure_sowing
      or ((new.seedbed_plan is distinct from old.seedbed_plan or new.activity_changes is distinct from old.activity_changes)
        and not coalesce(old.status='planned' and new.status='planned'
          and old.activity_changes#>'{0,transplantBatch}' is not null
          and new.last_request_payload->>0='revise-transplant-batch',false))
      or new.last_request_payload->>0='plan-draft'
      or (old.status='planned' and new.status='completed' and
        new.last_request_payload->>0 not in ('complete-draft-activity','complete-seedbed','complete-ground-work'))) then
    raise exception 'Review this activity in the draft planner' using errcode='22023';
  end if;
  return new;
end; $$;

revoke all on function public.myco_scope_before_transplant_sources(jsonb,jsonb,jsonb),
  public.myco_scope_transplant_positions(jsonb,jsonb,jsonb),public.myco_check_transplant_date(public.garden_tasks),
  public.myco_check_new_transplant_date(),public.revise_garden_transplant_batch(uuid,uuid,bigint,uuid,date,jsonb)
  from public,anon,authenticated;
grant execute on function public.revise_garden_transplant_batch(uuid,uuid,bigint,uuid,date,jsonb) to authenticated;

notify pgrst,'reload schema';
commit;
