begin;

create table public.garden_seedbeds (
  garden_id uuid primary key references public.gardens(id) on delete cascade,
  document jsonb not null,
  version bigint not null default 1 check (version > 0),
  last_request_id uuid not null,
  last_request_actor uuid references auth.users(id) on delete set null
);
alter table public.garden_seedbeds enable row level security;
revoke all on public.garden_seedbeds from public, anon, authenticated;
grant select (garden_id, document, version) on public.garden_seedbeds to authenticated;
create policy garden_seedbeds_read on public.garden_seedbeds for select to authenticated
using (exists (select 1 from public.gardens g where g.id = garden_id));

create function public.save_garden_seedbed(
  p_garden_id uuid, p_expected_version bigint, p_request_id uuid, p_document jsonb
)
returns public.garden_seedbeds language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens;
  saved public.garden_seedbeds;
  area jsonb;
  sowing jsonb;
  destination jsonb;
  plant jsonb;
  plan public.garden_tasks;
  target_bed jsonb;
  target_area jsonb;
  field text;
  quantity numeric;
begin
  -- The garden lock also serializes plan revisions and seedbed creation.
  garden := public.myco_activity_garden(p_garden_id);
  select * into saved from public.garden_seedbeds where garden_id = garden.id;
  if saved.last_request_id = p_request_id and saved.last_request_actor = (select auth.uid()) then
    if saved.document = p_document then return saved; end if;
    raise exception 'Request already used' using errcode = '22023';
  end if;
  if saved.version is distinct from p_expected_version then
    raise exception 'Seedbed changed; reload before saving' using errcode = '40001';
  end if;

  if p_request_id is null or jsonb_typeof(p_document) is distinct from 'object'
    or jsonb_typeof(p_document #> '{dimensions,widthCm}') is distinct from 'number'
    or jsonb_typeof(p_document #> '{dimensions,lengthCm}') is distinct from 'number'
    or (p_document #>> '{dimensions,widthCm}') !~ '^[0-9]+$'
    or (p_document #>> '{dimensions,lengthCm}') !~ '^[0-9]+$'
    or not public.myco_valid_garden_layout((p_document #>> '{dimensions,widthCm}')::bigint,
      (p_document #>> '{dimensions,lengthCm}')::bigint, p_document->'areas') then
    raise exception 'Invalid seedbed layout' using errcode = '22023';
  end if;
  for area in select value from jsonb_array_elements(p_document->'areas') loop
    if length(area->>'name') > 100 or length(area->>'id') > 128 then
      raise exception 'Invalid seedbed area' using errcode = '22023';
    end if;
    sowing := area->'sowing';
    if sowing is null then continue; end if;
    destination := sowing->'destination';
    plant := destination->'plant';
    if jsonb_typeof(sowing) is distinct from 'object'
      or jsonb_typeof(destination) is distinct from 'object'
      or jsonb_typeof(plant) is distinct from 'object'
      or jsonb_typeof(sowing->'seeds') is distinct from 'number' then
      raise exception 'Invalid seedbed sowing' using errcode = '22023';
    end if;
    quantity := (sowing->>'seeds')::numeric;
    if quantity <> trunc(quantity) or quantity not between 1 and 2147483647 then
      raise exception 'Invalid sowing count' using errcode = '22023';
    end if;
    foreach field in array array['count', 'taskVersion', 'areaNumber'] loop
      if jsonb_typeof(destination->field) is distinct from 'number' then
        raise exception 'Invalid destination quantity or revision' using errcode = '22023';
      end if;
      quantity := (destination->>field)::numeric;
      if quantity <> trunc(quantity) or quantity not between 1 and 9007199254740991 then
        raise exception 'Invalid destination quantity or revision' using errcode = '22023';
      end if;
    end loop;
    foreach field in array array['taskId', 'bedId', 'areaId', 'planTitle', 'bedName'] loop
      if jsonb_typeof(destination->field) is distinct from 'string' or btrim(destination->>field) = '' then
        raise exception 'Invalid destination label or identifier' using errcode = '22023';
      end if;
    end loop;
    if jsonb_typeof(plant->'id') is distinct from 'string' or btrim(plant->>'id') = ''
      or jsonb_typeof(plant->'name') is distinct from 'string' or btrim(plant->>'name') = ''
      or ((plant ? 'cultivarId' or plant ? 'cultivarName') and (
        jsonb_typeof(plant->'cultivarId') is distinct from 'string' or btrim(plant->>'cultivarId') = ''
        or jsonb_typeof(plant->'cultivarName') is distinct from 'string' or btrim(plant->>'cultivarName') = '')) then
      raise exception 'Invalid destination crop' using errcode = '22023';
    end if;

    -- Keep an existing link editable even after its plan is closed or replaced.
    if exists (select 1 from jsonb_array_elements(saved.document->'areas') old_area
      where old_area->>'id' = area->>'id' and old_area #> '{sowing,destination}' = destination) then
      continue;
    end if;
    select * into plan from public.garden_tasks
      where id = (destination->>'taskId')::uuid and garden_id = garden.id for share;
    if not found or plan.status <> 'planned' or plan.activity_type <> 'planting' or plan.planned_snapshot is null
      or plan.version <> (destination->>'taskVersion')::numeric then
      raise exception 'Planting plan changed; review destination again' using errcode = 'P0001';
    end if;
    select value into target_bed from jsonb_array_elements(plan.planned_snapshot->'beds')
      where value->>'id' = destination->>'bedId' and (plan.bed_id is null or plan.bed_id = value->>'id');
    select value into target_area
      from jsonb_array_elements(coalesce(target_bed #> '{areaPlan,areas}', target_bed #> '{plantingPlan,areas}'))
      where value->>'id' = destination->>'areaId' and (not target_bed ? 'areaPlan' or value->>'kind' = 'rows');
    if target_area is null or not exists (
      select 1 from jsonb_array_elements(case
        when target_area #>> '{pattern,kind}' = 'single' then jsonb_build_array(target_area->'pattern')
        when target_area ? 'pattern' then target_area #> '{pattern,entries}'
        else jsonb_build_array(target_area)
      end) component
      where component #>> '{plant,id}' = plant->>'id'
        and (component #>> '{plant,cultivarId}') is not distinct from (plant->>'cultivarId')
    ) then
      raise exception 'Choose a crop in the scheduled planting area' using errcode = '22023';
    end if;
  end loop;

  insert into public.garden_seedbeds as seedbed (garden_id, document, last_request_id, last_request_actor)
    values (garden.id, p_document, p_request_id, (select auth.uid()))
    on conflict (garden_id) do update set document = excluded.document, version = seedbed.version + 1,
      last_request_id = excluded.last_request_id, last_request_actor = excluded.last_request_actor
    returning * into saved;
  return saved;
end;
$$;
revoke all on function public.save_garden_seedbed(uuid, bigint, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.save_garden_seedbed(uuid, bigint, uuid, jsonb) to authenticated;

commit;
