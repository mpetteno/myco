begin;

create function public.record_garden_plant_outcome_batch(p_garden_id uuid, p_layout_id uuid, p_layout_version bigint,
  p_event_id uuid, p_occurred_on date, p_time_zone text, p_bed_id text, p_area_id text,
  p_groups jsonb, p_outcome text, p_title text, p_notes text)
returns public.garden_layout_events language plpgsql security definer set search_path='' as $$
declare
  garden public.gardens;
  latest public.garden_layout_events;
  saved public.garden_layout_events;
  today date;
  scene jsonb;
  bed jsonb;
  area jsonb;
  normalized jsonb;
  plan_key text;
  slots jsonb;
  occupied jsonb;
  remaining jsonb;
  payload jsonb;
  saved_groups jsonb := '[]';
  selected_positions jsonb := '{}';
  entry jsonb;
  positions jsonb;
  crop_key text;
  plant jsonb;
  plants jsonb;
  weight numeric;
  seen text[] := '{}';
  bed_index text;
  area_index text;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_event_id is null or p_layout_id is null or p_layout_version is null or p_time_zone is null
    or p_occurred_on is null or p_occurred_on < date '0001-01-01'
    or coalesce(p_outcome,'') not in ('picked','harvested','dead')
    or length(coalesce(btrim(p_title),'')) not between 1 and 120 or length(coalesce(p_notes,'')) > 2000
    or jsonb_typeof(p_groups) is distinct from 'array' then
    raise exception 'Check the outcome details' using errcode='22023';
  end if;
  if jsonb_array_length(p_groups) not between 1 and 8 then
    raise exception 'Choose at least one crop' using errcode='22023';
  end if;
  payload := jsonb_build_object('layoutId',p_layout_id,'layoutVersion',p_layout_version,'areaId',p_area_id,
    'occurredOn',p_occurred_on,'kind',p_outcome);
  select * into saved from public.garden_layout_events where id=p_event_id and garden_id=garden.id;
  if found then
    if saved.deleted_at is null and saved.actor_id=(select auth.uid()) and saved.last_request_id=p_event_id
      and saved.bed_id=p_bed_id and saved.title=btrim(p_title) and saved.notes=btrim(coalesce(p_notes,''))
      and saved.plant_outcome-'groups'=payload
      and (select jsonb_agg(g-array['plant','count'] order by n)
           from jsonb_array_elements(saved.plant_outcome->'groups') with ordinality as groups(g,n))=p_groups
    then return saved; end if;
    raise exception 'This request was already used' using errcode='40001';
  end if;

  today := (now() at time zone p_time_zone)::date;
  if p_occurred_on > today then
    raise exception 'Choose today or an earlier date' using errcode='22023';
  end if;
  select * into latest from public.garden_layout_events where garden_id=garden.id and deleted_at is null
    and event_date<=today order by event_date desc,event_order desc limit 1;
  if latest.id is distinct from p_layout_id or latest.version is distinct from p_layout_version then
    raise exception 'The current layout changed' using errcode='40001';
  end if;
  scene := coalesce(latest.display_snapshot,latest.snapshot);
  select value,(n-1)::text into bed,bed_index from jsonb_array_elements(scene->'beds') with ordinality b(value,n)
    where value->>'id'=p_bed_id;
  plan_key := case when bed ? 'areaPlan' then 'areaPlan' else 'plantingPlan' end;
  select value,(n-1)::text into area,area_index
    from jsonb_array_elements(bed#>array[plan_key,'areas']) with ordinality a(value,n)
    where value->>'id'=p_area_id;
  if area is null or (plan_key='areaPlan' and area->>'kind'<>'rows') then
    raise exception 'Choose a recorded row area' using errcode='22023';
  end if;

  if plan_key='plantingPlan' and (bed#>>'{plantingPlan,version}')::integer<5 then
    select jsonb_object_agg(position_id,s.crop_key) into slots
      from public.myco_legacy_outcome_positions(bed,bed->plan_key,area) s;
    plants := jsonb_build_array(area->'plant');
  else
    select item into normalized from jsonb_array_elements(public.myco_activity_areas(bed)) item
      where item->>'id'=p_area_id and item->>'kind'='rows' limit 1;
    select jsonb_object_agg(position_id,s.crop_key) into slots from public.myco_transplant_positions(normalized) s;
    select jsonb_agg(component->'plant') into plants
      from jsonb_array_elements(case when normalized#>>'{pattern,kind}'='single'
        then jsonb_build_array(normalized->'pattern') else normalized#>'{pattern,entries}' end) component;
  end if;
  if slots is null then raise exception 'Choose a recorded crop' using errcode='22023'; end if;

  select coalesce(jsonb_object_agg(id,key),'{}') into occupied from jsonb_each_text(slots) as slot(id,key)
    where (not area ? 'occupiedPlantPositions' or area->'occupiedPlantPositions' ? id)
      and not coalesce(area->'pendingTransplantCropKeys' ? key,false);
  for entry in select value from jsonb_array_elements(p_groups) loop
    crop_key := entry->>'cropKey';
    positions := entry->'positions';
    if jsonb_typeof(entry) is distinct from 'object' or jsonb_typeof(entry->'cropKey') is distinct from 'string'
      or crop_key=any(seen) or jsonb_typeof(positions) is distinct from 'array'
      or (entry-array['cropKey','positions','weightGrams'])<>'{}'::jsonb
      or coalesce(jsonb_typeof(entry->'weightGrams'),'') not in ('number','null') then
      raise exception 'Check the selected crops and weights' using errcode='22023';
    end if;
    if jsonb_array_length(positions) not between 1 and 20000
      or exists(select 1 from jsonb_array_elements(positions) p where jsonb_typeof(p)<>'string')
      or (select count(distinct value) from jsonb_array_elements(positions))<>jsonb_array_length(positions)
      or exists(select 1 from jsonb_array_elements_text(positions) p(id) where occupied->>p.id is distinct from crop_key) then
      raise exception 'Choose occupied positions of the selected crop' using errcode='22023';
    end if;
    weight := (entry->>'weightGrams')::numeric;
    if weight is not null and (p_outcome='dead' or weight<>trunc(weight) or weight not between 1 and 1000000000) then
      raise exception 'Check the harvest weight' using errcode='22023';
    end if;
    select item into plant from jsonb_array_elements(plants) item
      where public.myco_seedbed_crop_key(item)=crop_key limit 1;
    if plant is null then raise exception 'Choose a recorded crop' using errcode='22023'; end if;
    seen := array_append(seen,crop_key);
    select selected_positions || jsonb_object_agg(value,true) into selected_positions from jsonb_array_elements_text(positions);
    saved_groups := saved_groups || jsonb_build_array(entry || jsonb_build_object('plant',plant,'count',jsonb_array_length(positions)));
  end loop;

  if p_outcome<>'picked' then
    select coalesce(jsonb_agg(value order by value),'[]') into remaining from jsonb_object_keys(occupied) as ids(value)
      where not (selected_positions ? value);
    scene := jsonb_set(scene,array['beds',bed_index,plan_key,'areas',area_index,'occupiedPlantPositions'],remaining);
  end if;
  saved := public.save_garden_history_event(garden.id,p_event_id,null,p_event_id,today,p_title,p_notes,scene,'bed',p_bed_id);
  update public.garden_layout_events set plant_outcome=payload || jsonb_build_object('groups',saved_groups)
    where id=saved.id returning * into saved;
  return saved;
end;
$$;

revoke all on function public.record_garden_plant_outcome_batch(uuid,uuid,bigint,uuid,date,text,text,text,jsonb,text,text,text)
  from public,anon,authenticated;
grant execute on function public.record_garden_plant_outcome_batch(uuid,uuid,bigint,uuid,date,text,text,text,jsonb,text,text,text)
  to authenticated;

create or replace view public.garden_work_events with (security_invoker = true) as
select e.id, e.garden_id, e.event_order, e.event_date, e.title, e.notes,
  e.source_version, e.recorded_at, e.actor_id, e.event_kind, e.bed_id,
  e.planned_date, e.version, e.updated_at, e.deleted_at,
  (select b->>'name' from jsonb_array_elements(coalesce(e.display_snapshot,e.snapshot)->'beds') b
    where b->>'id'=e.bed_id limit 1) as bed_name,
  e.layout_only, case when e.plant_outcome ? 'groups' then
    (e.plant_outcome-array['groups','layoutId','layoutVersion']) || jsonb_build_object('groups',(
      select jsonb_agg(g-array['positions','cropKey'] order by n)
      from jsonb_array_elements(e.plant_outcome->'groups') with ordinality as groups(g,n)))
    else e.plant_outcome-array['positions','layoutId','layoutVersion','cropKey'] end as plant_outcome
from public.garden_layout_events e;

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
    select 'event-' || e.id, e.title, coalesce((e.plant_outcome->>'occurredOn')::date,e.event_date), coalesce(e.updated_at, e.recorded_at)
    from subscription s
    join public.garden_layout_events e on e.garden_id = s.garden_id
    where 'completed' = any(s.statuses) and e.deleted_at is null and not e.layout_only
      and (case when e.plant_outcome->>'kind' in ('picked','harvested') then 'harvest'
        when e.event_kind='mulch' then 'mulch' when e.event_kind='planting' then 'planting' else 'other' end) = any(s.activity_types)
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
