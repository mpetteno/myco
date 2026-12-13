begin;

alter table public.garden_layout_events add column plant_outcome jsonb;

create or replace view public.garden_work_events with (security_invoker = true) as
select e.id, e.garden_id, e.event_order, e.event_date, e.title, e.notes,
  e.source_version, e.recorded_at, e.actor_id, e.event_kind, e.bed_id,
  e.planned_date, e.version, e.updated_at, e.deleted_at,
  (select b->>'name' from jsonb_array_elements(coalesce(e.display_snapshot,e.snapshot)->'beds') b
    where b->>'id'=e.bed_id limit 1) as bed_name,
  e.layout_only, e.plant_outcome - array['positions','layoutId','layoutVersion','cropKey'] as plant_outcome
from public.garden_layout_events e;

create or replace view public.garden_task_drafts with (security_invoker=true) as
select id,garden_id,(planned_snapshot is not null) as has_snapshot,source_draft_id,planned_source_kind,planned_source_version,
  jsonb_array_length(completed_transplant_positions) as completed_transplant_count
from public.garden_tasks;

-- Standalone planting plans from before format 5 used different row margins.
create function public.myco_legacy_outcome_positions(bed jsonb, plan jsonb, area jsonb)
returns table (position_id text, crop_key text)
language plpgsql immutable set search_path='' as $$
declare
  version integer := (plan->>'version')::integer;
  along_width boolean := coalesce((case when version=1 then plan else area end)->>'rowDirection'='width',false);
  along_axis text := case when along_width then 'widthCm' else 'lengthCm' end;
  across_axis text := case when along_width then 'lengthCm' else 'widthCm' end;
  along_origin numeric := (area->>(case when along_width then 'xCm' else 'yCm' end))::numeric;
  across_origin numeric := (area->>(case when along_width then 'yCm' else 'xCm' end))::numeric;
  plant_step numeric := ceil((area->>'plantSpacingCm')::numeric/5)*5;
  row_step numeric := ceil((area->>'rowSpacingCm')::numeric/5)*5;
  along_span numeric;
  across_span numeric;
  edge numeric;
  rows numeric;
  columns numeric;
begin
  if version<=2 then
    edge := case when version=1 then 5 else 15 end;
    along_span := least((bed->>along_axis)::numeric-edge,along_origin+(area->>along_axis)::numeric-5)
      - greatest(edge,along_origin);
    across_span := least((bed->>across_axis)::numeric-edge,across_origin+(area->>across_axis)::numeric-5)
      - greatest(edge,across_origin);
  elsif version=3 then
    along_span := (area->>along_axis)::numeric - 2*greatest(5,ceil(coalesce(
      (area#>>'{plant,plantSpacingCm}')::numeric,(area->>'plantSpacingCm')::numeric)/10)*5);
    across_span := (area->>across_axis)::numeric - 2*greatest(5,ceil(coalesce(
      (area#>>'{plant,rowSpacingCm}')::numeric,(area->>'rowSpacingCm')::numeric)/10)*5);
  else
    along_span := (area->>along_axis)::numeric-40;
    across_span := (area->>across_axis)::numeric-40;
  end if;
  rows := coalesce(case when version>1 then (area->>'rowCount')::numeric end,floor(across_span/row_step)+1);
  columns := floor(along_span/plant_step)+1;
  if rows<1 or columns<1 or rows*columns>20000 then return; end if;
  return query select concat(r,':0:',c),public.myco_seedbed_crop_key(area->'plant')
    from generate_series(0,rows::integer-1) r cross join generate_series(0,columns::integer-1) c;
end;
$$;

create function public.record_garden_plant_outcome(p_garden_id uuid, p_layout_id uuid, p_layout_version bigint,
  p_event_id uuid, p_date date, p_time_zone text, p_bed_id text, p_area_id text, p_crop_key text,
  p_positions jsonb, p_outcome text, p_weight_grams integer, p_title text)
returns public.garden_layout_events language plpgsql security definer set search_path='' as $$
declare
  garden public.gardens;
  latest public.garden_layout_events;
  saved public.garden_layout_events;
  scene jsonb;
  bed jsonb;
  area jsonb;
  normalized jsonb;
  crop jsonb;
  plan_key text;
  slots jsonb;
  occupied jsonb;
  remaining jsonb;
  payload jsonb;
  outcome jsonb;
  bed_index text;
  area_index text;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_event_id is null or p_layout_id is null or p_layout_version is null or p_date is null
    or p_time_zone is null
    or coalesce(p_outcome,'') not in ('harvested','dead')
    or (p_weight_grams is not null and (p_outcome<>'harvested' or p_weight_grams not between 1 and 1000000000))
    or length(coalesce(btrim(p_title),'')) not between 1 and 120
    or jsonb_typeof(p_positions) is distinct from 'array' then
    raise exception 'Check the plant outcome' using errcode='22023';
  end if;
  if jsonb_array_length(p_positions) not between 1 and 20000
    or exists(select 1 from jsonb_array_elements(p_positions) p where jsonb_typeof(p)<>'string')
    or (select count(distinct value) from jsonb_array_elements(p_positions))<>jsonb_array_length(p_positions) then
    raise exception 'Choose occupied plant positions' using errcode='22023';
  end if;

  payload := jsonb_build_object('layoutId',p_layout_id,'layoutVersion',p_layout_version,'areaId',p_area_id,
    'cropKey',p_crop_key,'positions',p_positions,'kind',p_outcome,'weightGrams',p_weight_grams);
  select * into saved from public.garden_layout_events where id=p_event_id and garden_id=garden.id;
  if found then
    if saved.deleted_at is null and saved.actor_id=(select auth.uid()) and saved.last_request_id=p_event_id
      and saved.event_date=p_date and saved.bed_id=p_bed_id and saved.title=btrim(p_title)
      and saved.plant_outcome-array['plant','count']=payload then return saved; end if;
    raise exception 'This request was already used' using errcode='40001';
  end if;
  if p_date <> (now() at time zone p_time_zone)::date then
    raise exception 'Record plant outcomes from the current state' using errcode='22023';
  end if;

  select * into latest from public.garden_layout_events where garden_id=garden.id and deleted_at is null
    and event_date<=p_date order by event_date desc,event_order desc limit 1;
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
    select jsonb_object_agg(position_id,crop_key) into slots
      from public.myco_legacy_outcome_positions(bed,bed->plan_key,area);
    crop := area->'plant';
  else
    if area ? 'pattern' then
      normalized := area;
    else
      -- Unified row plans render with the format-5 margins, including legacy snapshots.
      normalized := (area - array['plant','plantSpacingCm']) || jsonb_build_object(
        'rowDirection',coalesce(area->'rowDirection','"length"'),'rowCount',coalesce(area->'rowCount','null'),
        'pattern',jsonb_build_object('kind','single','plant',area->'plant','plantSpacingCm',area->'plantSpacingCm'));
    end if;
    select jsonb_object_agg(position_id,crop_key) into slots from public.myco_transplant_positions(normalized);
    select entry->'plant' into crop
      from jsonb_array_elements(case when normalized#>>'{pattern,kind}'='single'
        then jsonb_build_array(normalized->'pattern') else normalized#>'{pattern,entries}' end) entry
      where public.myco_seedbed_crop_key(entry->'plant')=p_crop_key limit 1;
  end if;
  if crop is null or slots is null then raise exception 'Choose a recorded crop' using errcode='22023'; end if;

  select coalesce(jsonb_agg(id order by id),'[]') into occupied from jsonb_each_text(slots) as slot(id,crop_key)
    where (not area ? 'occupiedPlantPositions' or area->'occupiedPlantPositions' ? id)
      and not coalesce(area->'pendingTransplantCropKeys' ? crop_key,false);
  if not (occupied @> p_positions) or exists(select 1 from jsonb_array_elements_text(p_positions) p(id)
    where slots->>p.id is distinct from p_crop_key) then
    raise exception 'Choose occupied positions of the selected crop' using errcode='22023';
  end if;
  select coalesce(jsonb_agg(value order by value),'[]') into remaining from jsonb_array_elements_text(occupied)
    where not (p_positions ? value);
  scene := jsonb_set(scene,array['beds',bed_index,plan_key,'areas',area_index,'occupiedPlantPositions'],remaining);
  outcome := payload || jsonb_build_object('plant',crop,'count',jsonb_array_length(p_positions));
  saved := public.save_garden_history_event(garden.id,p_event_id,null,p_event_id,p_date,p_title,'',scene,'bed',p_bed_id);
  update public.garden_layout_events set plant_outcome=outcome where id=saved.id returning * into saved;
  return saved;
end;
$$;

revoke all on function public.myco_legacy_outcome_positions(jsonb,jsonb,jsonb),
  public.record_garden_plant_outcome(uuid,uuid,bigint,uuid,date,text,text,text,text,jsonb,text,integer,text)
  from public,anon,authenticated;
grant execute on function public.record_garden_plant_outcome(uuid,uuid,bigint,uuid,date,text,text,text,text,jsonb,text,integer,text)
  to authenticated;

notify pgrst,'reload schema';
commit;
