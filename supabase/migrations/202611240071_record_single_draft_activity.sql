begin;

create or replace function public.review_garden_draft_activities(p_garden_id uuid, p_draft_id uuid, p_version bigint, p_today date)
returns jsonb language sql security definer set search_path='' as $$
  with review as (
    select public.myco_review_draft_activities_before_preparation(p_garden_id,p_draft_id,p_version,p_today)
      || '{"bedPreparationPlanning":true,"bedPreparationAreaChanges":true,"replacementAreaPreparation":true}'::jsonb as info
  )
  select jsonb_set(info,'{related}',(info->'related') || coalesce((
    select jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'date',t.planned_date,
      'type',t.activity_type,'bedId',t.bed_id,'areaId',t.area_id,'changes',t.activity_changes,
      'seedbedPlan',t.seedbed_plan,'status',t.status,'sourceVersion',t.planned_source_version,
      'completedDate',t.completed_date,'groundWork',t.ground_work,'greenManureCut',t.green_manure_cut-'material')
      order by t.planned_date,t.task_order)
    from public.garden_tasks t
    where t.garden_id=p_garden_id and t.source_draft_id=p_draft_id
      and t.planned_source_version=p_version and t.status in ('completed','cancelled')
      and not exists(select 1 from jsonb_array_elements(info->'related') as entry where entry->>'id'=t.id::text)
  ),'[]'::jsonb)) from review
$$;

create function public.record_garden_draft_activity(p_garden_id uuid,p_draft_id uuid,p_version bigint,
  p_today date,p_base_id uuid,p_base_version bigint,p_request_id uuid,p_row jsonb,p_completed_date date,
  p_notes text,p_confirmed boolean,p_actual jsonb,p_time_zone text default 'UTC')
returns public.garden_tasks language plpgsql security definer set search_path='' as $$
declare
  garden public.gardens;
  receipt public.garden_activity_batches;
  task public.garden_tasks;
  payload jsonb;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_request_id is null or p_confirmed is distinct from true or jsonb_typeof(p_row) is distinct from 'object'
    or p_completed_date is null or length(coalesce(p_notes,''))>2000 then
    raise exception 'Review and confirm the completed activity' using errcode='22023';
  end if;
  payload := jsonb_build_array('record-draft-activity',p_draft_id,p_version,p_today,p_base_id,p_base_version,
    p_row,p_completed_date,btrim(coalesce(p_notes,'')),p_actual);
  select * into receipt from public.garden_activity_batches where garden_id=garden.id and request_id=p_request_id;
  if found then
    if receipt.actor_id is distinct from (select auth.uid()) or receipt.payload is distinct from payload then
      raise exception 'Request already used' using errcode='22023';
    end if;
    select * into strict task from public.garden_tasks where garden_id=garden.id and id=receipt.task_ids[1];
    return task;
  end if;
  if p_completed_date>(now() at time zone coalesce(p_time_zone,'UTC'))::date then
    raise exception 'Choose today or an earlier date to record this activity' using errcode='P4522';
  end if;
  if exists (select 1 from public.garden_layout_events
    where garden_id=garden.id and source_draft_id=p_draft_id and source_draft_version=p_version
      and event_kind='layout' and planned_date is null and deleted_at is null) then
    raise exception 'This draft version has been recorded' using errcode='P4514';
  end if;

  select * into strict task from public.schedule_garden_draft_activities(p_garden_id,p_draft_id,p_version,
    p_today,p_base_id,p_base_version,gen_random_uuid(),
    jsonb_build_array(jsonb_set(p_row,'{plannedDate}',to_jsonb(p_completed_date))));
  if task.seedbed_plan is not null then
    task := public.complete_garden_seedbed_task(garden.id,task.id,task.version,p_request_id,
      p_completed_date,p_notes,p_confirmed,p_actual);
  elsif task.ground_work is not null and task.activity_changes='[]'::jsonb then
    task := public.complete_garden_ground_work(garden.id,task.id,task.version,p_request_id,
      p_completed_date,p_notes,p_confirmed,(p_actual #>> '{}')::numeric);
  else
    task := public.complete_garden_draft_activity(garden.id,task.id,task.version,p_request_id,
      p_completed_date,p_notes,p_confirmed);
  end if;
  insert into public.garden_activity_batches values(garden.id,p_request_id,(select auth.uid()),payload,array[task.id]);
  return task;
end;
$$;

revoke all on function public.record_garden_draft_activity(uuid,uuid,bigint,date,uuid,bigint,uuid,jsonb,date,text,boolean,jsonb,text)
  from public,anon,authenticated;
grant execute on function public.record_garden_draft_activity(uuid,uuid,bigint,date,uuid,bigint,uuid,jsonb,date,text,boolean,jsonb,text)
  to authenticated;

notify pgrst, 'reload schema';
commit;
