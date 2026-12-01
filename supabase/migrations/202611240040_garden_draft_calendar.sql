begin;

-- The existing gardens document remains the working draft. Named alternatives and
-- scheduled snapshots are independent; no existing document or record is rewritten.
create table public.garden_drafts (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 120),
  document jsonb not null check (public.myco_valid_history_document(document)),
  version bigint not null default 1 check (version > 0),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_request_id uuid not null,
  last_request_actor uuid references auth.users(id) on delete set null,
  last_request_payload jsonb not null
);
create index garden_drafts_garden_idx on public.garden_drafts(garden_id,created_at,id);
alter table public.garden_drafts enable row level security;
revoke all on public.garden_drafts from public,anon,authenticated;
grant select on public.garden_drafts to authenticated;
create policy garden_drafts_read on public.garden_drafts for select to authenticated
using (exists(select 1 from public.gardens g where g.id=garden_id));

alter table public.garden_tasks
  add column planned_snapshot jsonb check(planned_snapshot is null or public.myco_valid_history_document(planned_snapshot)),
  add column source_draft_id uuid references public.garden_drafts(id) on delete set null,
  add column planned_source_kind text check(planned_source_kind in ('working','draft')),
  add column planned_source_version bigint check(planned_source_version > 0),
  add constraint garden_tasks_snapshot_source check((planned_snapshot is null and planned_source_kind is null and planned_source_version is null)
    or (planned_snapshot is not null and planned_source_kind is not null and planned_source_version is not null));
alter table public.garden_layout_events
  add column source_draft_id uuid references public.garden_drafts(id) on delete set null,
  add column source_draft_version bigint check(source_draft_version > 0);

create function public.save_garden_draft(p_garden_id uuid,p_draft_id uuid,p_expected_version bigint,p_request_id uuid,p_title text,p_document jsonb)
returns public.garden_drafts language plpgsql security definer set search_path='' as $$
declare garden public.gardens; existing public.garden_drafts; result public.garden_drafts; payload jsonb;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_draft_id is null or p_request_id is null or p_title is null or length(btrim(p_title)) not between 1 and 120
    or not public.myco_valid_history_document(p_document) then raise exception 'Check draft title and garden layout' using errcode='22023'; end if;
  payload := jsonb_build_array(btrim(p_title),p_document);
  select * into existing from public.garden_drafts where id=p_draft_id for update;
  if found then
    if existing.garden_id<>garden.id then raise exception 'Draft unavailable' using errcode='42501'; end if;
    if existing.last_request_id=p_request_id and existing.last_request_actor=(select auth.uid()) then
      if existing.last_request_payload=payload then return existing; end if;
      raise exception 'Request already used' using errcode='22023';
    end if;
    if p_expected_version is null or existing.version<>p_expected_version then raise exception 'Draft changed; reload before saving' using errcode='40001'; end if;
    update public.garden_drafts set title=btrim(p_title),document=p_document,version=version+1,updated_at=clock_timestamp(),
      last_request_id=p_request_id,last_request_actor=(select auth.uid()),last_request_payload=payload where id=existing.id returning * into result;
  else
    if p_expected_version is not null then raise exception 'Draft unavailable' using errcode='P0002'; end if;
    insert into public.garden_drafts(id,garden_id,title,document,created_by,last_request_id,last_request_actor,last_request_payload)
      values(p_draft_id,garden.id,btrim(p_title),p_document,(select auth.uid()),p_request_id,(select auth.uid()),payload) returning * into result;
  end if;
  return result;
end; $$;

-- Read a saved source under the same garden lock used for planning and recording.
create function public.myco_draft_document(p_garden public.gardens,p_draft_id uuid,p_version bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare draft public.garden_drafts;
begin
  if p_version is null or p_version<1 then raise exception 'Review a saved draft' using errcode='22023'; end if;
  if p_draft_id is null then
    if p_garden.version<>p_version then raise exception 'Working draft changed; review again' using errcode='40001'; end if;
    return jsonb_build_object('name',p_garden.name,'dimensions',jsonb_build_object('widthCm',p_garden.width_cm,'lengthCm',p_garden.length_cm),'beds',p_garden.beds);
  end if;
  select * into draft from public.garden_drafts where id=p_draft_id and garden_id=p_garden.id for share;
  if not found then raise exception 'Draft unavailable' using errcode='42501'; end if;
  if draft.version<>p_version then raise exception 'Draft changed; review again' using errcode='40001'; end if;
  return draft.document;
end; $$;

create function public.plan_garden_draft(
  p_garden_id uuid,p_draft_id uuid,p_draft_version bigint,p_task_id uuid,p_expected_version bigint,p_request_id uuid,
  p_bed_id text,p_activity_type text,p_planned_date date,p_title text,p_notes text,p_work_recap text,p_work_items jsonb
) returns public.garden_tasks language plpgsql security definer set search_path='' as $$
declare garden public.gardens; existing public.garden_tasks; result public.garden_tasks; document jsonb; payload jsonb; chosen_bed_name text;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_task_id is null or p_request_id is null or p_draft_version is null or p_draft_version<1
    or p_activity_type is null or p_activity_type not in ('planting','mulch','care','harvest','other')
    or p_planned_date is null or p_planned_date not between date '0001-01-01' and date '9999-12-31'
    or p_title is null or length(btrim(p_title)) not between 1 and 120 or length(coalesce(p_notes,''))>2000
    or p_work_recap is null or length(p_work_recap)>4000 or not public.myco_valid_task_work(p_work_items)
    or (p_bed_id is not null and length(btrim(p_bed_id)) not between 1 and 128) then raise exception 'Check draft, date and activity' using errcode='22023'; end if;
  payload := jsonb_build_array('plan-draft',p_draft_id,p_draft_version,p_bed_id,p_activity_type,p_planned_date,btrim(p_title),btrim(coalesce(p_notes,'')),btrim(p_work_recap),p_work_items);
  select * into existing from public.garden_tasks where id=p_task_id for update;
  if found then
    if existing.garden_id<>garden.id then raise exception 'Task unavailable' using errcode='42501'; end if;
    if existing.last_request_id=p_request_id and existing.last_request_actor=(select auth.uid()) then
      if existing.last_request_payload=payload then return existing; end if;
      raise exception 'Request already used' using errcode='22023';
    end if;
    if p_expected_version is null or existing.version<>p_expected_version or existing.status<>'planned' then raise exception 'Plan changed; review again' using errcode='40001'; end if;
  elsif p_expected_version is not null then raise exception 'Task unavailable' using errcode='P0002'; end if;
  document := public.myco_draft_document(garden,p_draft_id,p_draft_version);
  if p_bed_id is not null then
    select item->>'name' into chosen_bed_name from jsonb_array_elements(document->'beds') item where item->>'id'=p_bed_id;
    if not found then raise exception 'Choose a bed in this draft' using errcode='22023'; end if;
  end if;
  if existing.id is null then
    insert into public.garden_tasks(id,garden_id,bed_id,bed_name,activity_type,planned_date,title,notes,work_recap,work_items,
      planned_snapshot,source_draft_id,planned_source_kind,planned_source_version,created_by,last_request_id,last_request_actor,last_request_payload)
    values(p_task_id,garden.id,p_bed_id,chosen_bed_name,p_activity_type,p_planned_date,btrim(p_title),btrim(coalesce(p_notes,'')),btrim(p_work_recap),p_work_items,
      document,p_draft_id,case when p_draft_id is null then 'working' else 'draft' end,p_draft_version,(select auth.uid()),p_request_id,(select auth.uid()),payload) returning * into result;
  else
    update public.garden_tasks set bed_id=p_bed_id,bed_name=chosen_bed_name,activity_type=p_activity_type,planned_date=p_planned_date,title=btrim(p_title),notes=btrim(coalesce(p_notes,'')),
      work_recap=btrim(p_work_recap),work_items=p_work_items,planned_snapshot=document,source_draft_id=p_draft_id,
      planned_source_kind=case when p_draft_id is null then 'working' else 'draft' end,planned_source_version=p_draft_version,
      version=version+1,updated_at=clock_timestamp(),last_request_id=p_request_id,last_request_actor=(select auth.uid()),last_request_payload=payload where id=existing.id returning * into result;
  end if;
  return result;
end; $$;

create function public.complete_garden_draft_task(p_garden_id uuid,p_task_id uuid,p_expected_version bigint,p_request_id uuid,p_completed_date date,p_notes text,p_confirmed boolean)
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
  if task.planned_snapshot is null then raise exception 'Attach a saved draft before recording this legacy task' using errcode='22023'; end if;
  if task.bed_id is not null and not exists(select 1 from jsonb_array_elements(task.planned_snapshot->'beds') b where b->>'id'=task.bed_id) then raise exception 'Planned bed unavailable' using errcode='22023'; end if;
  insert into public.garden_layout_events(id,garden_id,event_date,title,notes,source_version,snapshot,actor_id,event_kind,bed_id,planned_date,last_request_id,source_draft_id,source_draft_version)
    values(gen_random_uuid(),garden.id,p_completed_date,task.title,btrim(coalesce(p_notes,'')),garden.version,task.planned_snapshot,(select auth.uid()),
      case when task.bed_id is null then 'layout' else 'bed' end,task.bed_id,task.planned_date,p_request_id,task.source_draft_id,task.planned_source_version) returning * into recorded;
  update public.garden_tasks set status='completed',completed_date=p_completed_date,completed_notes=btrim(coalesce(p_notes,'')),completion_event_id=recorded.id,
    version=version+1,updated_at=clock_timestamp(),last_request_id=p_request_id,last_request_actor=(select auth.uid()),last_request_payload=payload where id=task.id returning * into result;
  return result;
end; $$;

create function public.record_garden_draft(p_garden_id uuid,p_draft_id uuid,p_draft_version bigint,p_event_id uuid,p_request_id uuid,p_date date,p_title text,p_notes text,p_bed_id text)
returns public.garden_layout_events language plpgsql security definer set search_path='' as $$
declare garden public.gardens; existing public.garden_layout_events; result public.garden_layout_events; document jsonb;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_event_id is null or p_request_id is null or p_draft_version is null or p_draft_version<1
    or p_date is null or p_date not between date '0001-01-01' and date '9999-12-31'
    or p_title is null or length(btrim(p_title)) not between 1 and 120 or length(coalesce(p_notes,''))>2000
    or (p_bed_id is not null and length(btrim(p_bed_id)) not between 1 and 128) then raise exception 'Check the recorded draft details' using errcode='22023'; end if;
  select * into existing from public.garden_layout_events where id=p_event_id for update;
  if found then
    if existing.garden_id<>garden.id then raise exception 'Record unavailable' using errcode='42501'; end if;
    if existing.deleted_at is null and existing.actor_id=(select auth.uid()) and existing.last_request_id=p_request_id
      and existing.event_date=p_date and existing.title=btrim(p_title) and existing.notes=btrim(coalesce(p_notes,''))
      and existing.bed_id is not distinct from p_bed_id and existing.source_draft_id is not distinct from p_draft_id and existing.source_draft_version=p_draft_version then return existing; end if;
    raise exception 'Record changed or request already used' using errcode='40001';
  end if;
  document := public.myco_draft_document(garden,p_draft_id,p_draft_version);
  if p_bed_id is not null and not exists(select 1 from jsonb_array_elements(document->'beds') b where b->>'id'=p_bed_id) then raise exception 'Choose a bed in this draft' using errcode='22023'; end if;
  insert into public.garden_layout_events(id,garden_id,event_date,title,notes,source_version,snapshot,actor_id,event_kind,bed_id,last_request_id,source_draft_id,source_draft_version)
    values(p_event_id,garden.id,p_date,btrim(p_title),btrim(coalesce(p_notes,'')),garden.version,document,(select auth.uid()),case when p_bed_id is null then 'layout' else 'bed' end,p_bed_id,p_request_id,p_draft_id,p_draft_version) returning * into result;
  return result;
end; $$;

create or replace function public.save_garden_task(
  p_garden_id uuid, p_task_id uuid, p_expected_version bigint, p_request_id uuid,
  p_bed_id text, p_activity_type text, p_planned_date date, p_title text, p_notes text,
  p_cancel boolean default false
) returns public.garden_tasks language plpgsql security definer set search_path='' as $$
declare
  garden public.gardens; existing public.garden_tasks; result public.garden_tasks;
  request_payload jsonb; chosen_bed_name text;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_task_id is null or p_request_id is null or p_cancel is null
    or p_activity_type is null or p_activity_type not in ('planting','mulch','care','harvest','other')
    or p_planned_date is null or p_planned_date not between date '0001-01-01' and date '9999-12-31'
    or p_title is null or length(btrim(p_title)) not between 1 and 120
    or length(coalesce(p_notes,'')) > 2000
    or (p_bed_id is not null and length(btrim(p_bed_id)) not between 1 and 128) then
    raise exception 'Check task date, title, activity and bed' using errcode='22023';
  end if;
  request_payload := jsonb_build_array('save',p_bed_id,p_activity_type,p_planned_date,btrim(p_title),btrim(coalesce(p_notes,'')),p_cancel);
  select * into existing from public.garden_tasks where id=p_task_id for update;
  if found then
    if existing.garden_id <> garden.id then raise exception 'Task unavailable' using errcode='42501'; end if;
    if existing.planned_snapshot is not null then raise exception 'Open the planned draft to edit this activity' using errcode='22023'; end if;
    if existing.last_request_id=p_request_id and existing.last_request_actor=(select auth.uid()) then
      if existing.last_request_payload=request_payload then return existing; end if;
      raise exception 'Request already used' using errcode='22023';
    end if;
    if p_expected_version is null or existing.version<>p_expected_version then raise exception 'Task changed' using errcode='40001'; end if;
    if existing.status<>'planned' then raise exception 'Task is no longer planned' using errcode='40001'; end if;
  elsif p_expected_version is not null or p_cancel then
    raise exception 'Task unavailable' using errcode='P0002';
  end if;
  if p_bed_id is not null and not p_cancel then
    select b->>'name' into chosen_bed_name from jsonb_array_elements(garden.beds) b where b->>'id'=p_bed_id;
    if not found then raise exception 'Choose an existing bed' using errcode='22023'; end if;
  end if;
  if existing.id is null then
    insert into public.garden_tasks(id,garden_id,bed_id,bed_name,activity_type,planned_date,title,notes,created_by,last_request_id,last_request_actor,last_request_payload)
    values(p_task_id,garden.id,p_bed_id,chosen_bed_name,p_activity_type,p_planned_date,btrim(p_title),btrim(coalesce(p_notes,'')),(select auth.uid()),p_request_id,(select auth.uid()),request_payload)
    returning * into result;
  else
    update public.garden_tasks set bed_id=p_bed_id,bed_name=case when p_cancel then existing.bed_name else chosen_bed_name end,
      activity_type=p_activity_type,planned_date=p_planned_date,title=btrim(p_title),notes=btrim(coalesce(p_notes,'')),
      status=case when p_cancel then 'cancelled' else 'planned' end,version=version+1,updated_at=clock_timestamp(),
      last_request_id=p_request_id,last_request_actor=(select auth.uid()),last_request_payload=request_payload
    where id=existing.id returning * into result;
  end if;
  return result;
end; $$;

-- Old clients must not record their current working garden in place of a planned snapshot.
create or replace function public.complete_garden_task(
  p_garden_id uuid,p_task_id uuid,p_expected_version bigint,p_garden_version bigint,
  p_request_id uuid,p_completed_date date,p_notes text,p_confirmed boolean
) returns public.garden_tasks language plpgsql security definer set search_path='' as $$
declare
  garden public.gardens; task public.garden_tasks; result public.garden_tasks;
  recorded public.garden_layout_events; request_payload jsonb;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_task_id is null or p_request_id is null or p_confirmed is distinct from true
    or p_expected_version is null or p_expected_version<1 or p_garden_version is null or p_garden_version<1
    or p_completed_date is null or p_completed_date not between date '0001-01-01' and date '9999-12-31'
    or length(coalesce(p_notes,''))>2000 then
    raise exception 'Review and confirm the completed work' using errcode='22023';
  end if;
  request_payload := jsonb_build_array('complete',p_completed_date,btrim(coalesce(p_notes,'')));
  select * into task from public.garden_tasks where id=p_task_id and garden_id=garden.id for update;
  if not found then raise exception 'Task unavailable' using errcode='P0002'; end if;
  if task.planned_snapshot is not null then raise exception 'Open the planned draft to record completion' using errcode='22023'; end if;
  if task.last_request_id=p_request_id and task.last_request_actor=(select auth.uid()) then
    if task.last_request_payload=request_payload and task.status='completed' then return task; end if;
    raise exception 'Request already used' using errcode='22023';
  end if;
  if task.version<>p_expected_version or task.status<>'planned' or garden.version<>p_garden_version then
    raise exception 'Task or saved garden changed; review again' using errcode='40001';
  end if;
  if task.bed_id is null then
    recorded := public.record_garden_layout_event(garden.id,garden.version,gen_random_uuid(),p_completed_date,task.title,p_notes);
  else
    recorded := public.record_bed_changes(garden.id,garden.version,gen_random_uuid(),task.bed_id,p_completed_date,task.title,p_notes);
  end if;
  update public.garden_tasks set status='completed',completed_date=p_completed_date,completed_notes=btrim(coalesce(p_notes,'')),
    completion_event_id=recorded.id,version=version+1,updated_at=clock_timestamp(),
    last_request_id=p_request_id,last_request_actor=(select auth.uid()),last_request_payload=request_payload
  where id=task.id returning * into result;
  return result;
end; $$;

revoke all on function public.save_garden_draft(uuid,uuid,bigint,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.save_garden_draft(uuid,uuid,bigint,uuid,text,jsonb) to authenticated;
revoke all on function public.plan_garden_draft(uuid,uuid,bigint,uuid,bigint,uuid,text,text,date,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.plan_garden_draft(uuid,uuid,bigint,uuid,bigint,uuid,text,text,date,text,text,text,jsonb) to authenticated;
revoke all on function public.complete_garden_draft_task(uuid,uuid,bigint,uuid,date,text,boolean) from public,anon,authenticated;
grant execute on function public.complete_garden_draft_task(uuid,uuid,bigint,uuid,date,text,boolean) to authenticated;
revoke all on function public.record_garden_draft(uuid,uuid,bigint,uuid,uuid,date,text,text,text) from public,anon,authenticated;
grant execute on function public.record_garden_draft(uuid,uuid,bigint,uuid,uuid,date,text,text,text) to authenticated;
revoke all on function public.myco_draft_document(public.gardens,uuid,bigint) from public,anon,authenticated;

create view public.garden_task_drafts with (security_invoker=true) as
select id,garden_id,(planned_snapshot is not null) as has_snapshot,source_draft_id,planned_source_kind,planned_source_version from public.garden_tasks;
revoke all on public.garden_task_drafts from public,anon,authenticated;
grant select on public.garden_task_drafts to authenticated;

create function public.revise_garden_draft_task(p_garden_id uuid,p_task_id uuid,p_expected_version bigint,p_request_id uuid,
  p_planned_date date,p_title text,p_notes text,p_activity_type text,p_work_recap text,p_work_items jsonb,p_cancel boolean)
returns public.garden_tasks language plpgsql security definer set search_path='' as $$
declare garden public.gardens; existing public.garden_tasks; result public.garden_tasks; payload jsonb;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_task_id is null or p_request_id is null or p_expected_version is null or p_expected_version<1 or p_cancel is null
    or p_planned_date is null or p_planned_date not between date '0001-01-01' and date '9999-12-31'
    or p_title is null or length(btrim(p_title)) not between 1 and 120 or length(coalesce(p_notes,''))>2000
    or p_activity_type is null or p_activity_type not in ('planting','mulch','care','harvest','other')
    or p_work_recap is null or length(p_work_recap)>4000 or not public.myco_valid_task_work(p_work_items) then raise exception 'Check planned activity details' using errcode='22023'; end if;
  payload := jsonb_build_array('revise-plan',p_planned_date,btrim(p_title),btrim(coalesce(p_notes,'')),p_activity_type,btrim(p_work_recap),p_work_items,p_cancel);
  select * into existing from public.garden_tasks where id=p_task_id and garden_id=garden.id for update;
  if not found then raise exception 'Plan unavailable' using errcode='42501'; end if;
  if existing.last_request_id=p_request_id and existing.last_request_actor=(select auth.uid()) then
    if existing.last_request_payload=payload then return existing; end if;
    raise exception 'Request already used' using errcode='22023';
  end if;
  if existing.version<>p_expected_version or existing.status<>'planned' then raise exception 'Plan changed; review again' using errcode='40001'; end if;
  update public.garden_tasks set planned_date=p_planned_date,title=btrim(p_title),notes=btrim(coalesce(p_notes,'')),activity_type=p_activity_type,
    work_recap=btrim(p_work_recap),work_items=p_work_items,status=case when p_cancel then 'cancelled' else 'planned' end,
    version=version+1,updated_at=clock_timestamp(),last_request_id=p_request_id,last_request_actor=(select auth.uid()),last_request_payload=payload
    where id=existing.id returning * into result;
  return result;
end; $$;
revoke all on function public.revise_garden_draft_task(uuid,uuid,bigint,uuid,date,text,text,text,text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.revise_garden_draft_task(uuid,uuid,bigint,uuid,date,text,text,text,text,jsonb,boolean) to authenticated;

create function public.delete_garden_draft(p_garden_id uuid,p_draft_id uuid,p_expected_version bigint)
returns void language plpgsql security definer set search_path='' as $$
declare garden public.gardens; draft public.garden_drafts;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_draft_id is null or p_expected_version is null or p_expected_version<1 then raise exception 'Choose a saved draft' using errcode='22023'; end if;
  select * into draft from public.garden_drafts where id=p_draft_id for update;
  if not found then return; end if;
  if draft.garden_id<>garden.id then raise exception 'Draft unavailable' using errcode='42501'; end if;
  if draft.version<>p_expected_version then raise exception 'Draft changed; review again' using errcode='40001'; end if;
  delete from public.garden_drafts where id=draft.id;
end; $$;
revoke all on function public.delete_garden_draft(uuid,uuid,bigint) from public,anon,authenticated;
grant execute on function public.delete_garden_draft(uuid,uuid,bigint) to authenticated;

notify pgrst,'reload schema';
commit;
