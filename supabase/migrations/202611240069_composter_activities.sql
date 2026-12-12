begin;

alter table public.garden_layout_events add column layout_only boolean not null default false;

create or replace view public.garden_work_events with (security_invoker = true) as
select e.id, e.garden_id, e.event_order, e.event_date, e.title, e.notes,
  e.source_version, e.recorded_at, e.actor_id, e.event_kind, e.bed_id,
  e.planned_date, e.version, e.updated_at, e.deleted_at,
  (select b->>'name' from jsonb_array_elements(coalesce(e.display_snapshot,e.snapshot)->'beds') b
    where b->>'id'=e.bed_id limit 1) as bed_name,
  e.layout_only
from public.garden_layout_events e;

drop function public.save_actual_garden_composters(uuid,uuid,bigint,uuid,date,text,jsonb);
create function public.save_actual_garden_composters(p_garden_id uuid,p_layout_id uuid,p_layout_version bigint,
  p_event_id uuid,p_date date,p_title text,p_composters jsonb,p_notes text default '')
returns public.garden_layout_events language plpgsql security definer set search_path='' as $$
declare
  garden public.gardens;
  latest public.garden_layout_events;
  saved public.garden_layout_events;
  scene jsonb;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_event_id is null or p_date is null or jsonb_typeof(p_composters) is distinct from 'array' then
    raise exception 'Check the composter change' using errcode='22023';
  end if;
  select * into saved from public.garden_layout_events where id=p_event_id and garden_id=garden.id;
  if found then
    if saved.deleted_at is null and saved.last_request_id=p_event_id and saved.actor_id=(select auth.uid())
      and saved.event_date=p_date and saved.snapshot->'composters'=p_composters
      and saved.title=btrim(p_title) and saved.notes=btrim(coalesce(p_notes,'')) then return saved; end if;
    raise exception 'This request was already used' using errcode='40001';
  end if;

  select * into latest from public.garden_layout_events where garden_id=garden.id and deleted_at is null
    and event_date<=p_date order by event_date desc,event_order desc limit 1;
  if latest.id is distinct from p_layout_id or latest.version is distinct from p_layout_version then
    raise exception 'The current layout changed' using errcode='40001';
  end if;

  scene := coalesce(latest.display_snapshot,public.myco_activity_empty_scene(garden))
    || jsonb_build_object('composters',p_composters);
  saved := public.save_garden_history_event(garden.id,p_event_id,null,p_event_id,p_date,p_title,p_notes,scene,'layout',null);

  -- Keep position-only changes available to layout readers and omit them from activities.
  if (select jsonb_agg(bin-'xCm'-'yCm' order by bin->>'id')
        from jsonb_array_elements(coalesce(latest.display_snapshot->'composters','[]'::jsonb)) bin)
    is not distinct from
     (select jsonb_agg(bin-'xCm'-'yCm' order by bin->>'id')
        from jsonb_array_elements(p_composters) bin) then
    update public.garden_layout_events set layout_only=true where id=saved.id returning * into saved;
  end if;
  return saved;
end; $$;
revoke all on function public.save_actual_garden_composters(uuid,uuid,bigint,uuid,date,text,jsonb,text) from public,anon;
grant execute on function public.save_actual_garden_composters(uuid,uuid,bigint,uuid,date,text,jsonb,text) to authenticated;

create or replace function public.read_garden_calendar_subscription(p_subscription_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with subscription as materialized (
    select s.garden_id, g.name, s.statuses, s.activity_types
    from public.garden_calendar_subscriptions s
    join public.gardens g on g.id = s.garden_id and g.owner_id = s.owner_id
    where s.id = p_subscription_id
  ), activities as (
    select 'task-' || t.id as id,
      case when t.status = 'completed' then coalesce(e.title, t.title) else t.title end as title,
      case when t.status = 'completed' then coalesce(e.event_date, t.completed_date) else t.planned_date end as day,
      greatest(t.updated_at, e.updated_at) as updated_at
    from subscription s
    join public.garden_tasks t on t.garden_id = s.garden_id
    left join public.garden_layout_events e on e.id = t.completion_event_id and e.garden_id = s.garden_id
    where t.status = any(s.statuses) and t.activity_type = any(s.activity_types)
      and (
        t.status = 'planned'
        or (e.id is not null and e.deleted_at is null)
        or (e.id is null and (
          t.activity_type in ('seedbed_sowing', 'seedbed_loss', 'seedbed_discard')
          or (t.activity_changes = '[]'::jsonb and t.green_manure_cut is null)
        ))
      )
    union all
    select 'event-' || e.id, e.title, e.event_date, coalesce(e.updated_at, e.recorded_at)
    from subscription s
    join public.garden_layout_events e on e.garden_id = s.garden_id
    where 'completed' = any(s.statuses) and e.deleted_at is null and not e.layout_only
      and (case e.event_kind when 'mulch' then 'mulch' when 'planting' then 'planting' else 'other' end) = any(s.activity_types)
      and not exists (
        select 1 from public.garden_tasks t where t.garden_id = s.garden_id and t.completion_event_id = e.id
      )
  )
  select jsonb_build_object('name', s.name, 'events', coalesce(
    (select jsonb_agg(a order by a.day, a.id) from activities a), '[]'::jsonb
  )) from subscription s;
$$;

notify pgrst, 'reload schema';
commit;
