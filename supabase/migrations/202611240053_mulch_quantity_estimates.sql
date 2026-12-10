begin;

alter table public.mulch_types
  add column estimate_mode text,
  add column default_depth_cm numeric,
  add constraint mulch_estimate_mode check (estimate_mode is null or (plant_type_id is null and estimate_mode in ('bulk', 'sheet'))),
  add constraint mulch_default_depth check (default_depth_cm is null or (
    estimate_mode is not distinct from 'bulk' and default_depth_cm > 0 and default_depth_cm <= 9007199254740991
  ));

grant insert (estimate_mode, default_depth_cm), update (estimate_mode, default_depth_cm) on public.mulch_types to authenticated;

-- These are editable planning defaults. Keep the starter fallback in mulchEstimate.ts in sync.
update public.mulch_types material
set estimate_mode = starter.mode, default_depth_cm = starter.depth_cm
from (values
  ('leaves', 'organic', 'bulk', 5::numeric),
  ('fieno', 'organic', 'bulk', 5),
  ('paglia', 'organic', 'bulk', 5),
  ('sfalci d''erba', 'organic', 'bulk', 0.5),
  ('corteccia', 'organic', 'bulk', 8),
  ('compost', 'organic', 'bulk', 3),
  ('cartone', 'organic', 'sheet', null),
  ('telo sintetico', 'synthetic', 'sheet', null)
) as starter(name, category, mode, depth_cm)
join public.mulch_categories category on category.code = starter.category
where lower(btrim(material.name)) = starter.name and material.category_id = category.id;

-- Unified area validation delegates its mulch layers to this same validator.
create or replace function public.myco_valid_mulch_plans(beds jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  bed jsonb; plan jsonb; area jsonb; layer jsonb; material jsonb;
  mode text; living boolean;
  field text; value numeric; w numeric; l numeric;
begin
  if jsonb_typeof(beds) is distinct from 'array' then return false; end if;
  for bed in select jsonb_array_elements(beds) loop
    if not (bed ? 'mulchPlan') then continue; end if;
    plan := bed->'mulchPlan';
    if jsonb_typeof(plan) is distinct from 'object'
      or plan->'version' is distinct from '1'::jsonb
      or jsonb_typeof(plan->'areas') is distinct from 'array'
      or jsonb_typeof(bed->'widthCm') is distinct from 'number'
      or jsonb_typeof(bed->'lengthCm') is distinct from 'number' then return false; end if;
    if jsonb_array_length(plan->'areas') not between 1 and 12 then return false; end if;
    w := (bed->>'widthCm')::numeric; l := (bed->>'lengthCm')::numeric;
    for area in select jsonb_array_elements(plan->'areas') loop
      if jsonb_typeof(area) is distinct from 'object'
        or jsonb_typeof(area->'id') is distinct from 'string'
        or length(area->>'id') > 128 or length(btrim(area->>'id')) = 0
        or jsonb_typeof(area->'name') is distinct from 'string'
        or length(btrim(area->>'name')) not between 1 and 100
        or jsonb_typeof(area->'layers') is distinct from 'array' then return false; end if;
      foreach field in array array['xCm','yCm','widthCm','lengthCm'] loop
        if jsonb_typeof(area->field) is distinct from 'number' then return false; end if;
        value := (area->>field)::numeric;
        if value <> trunc(value) or mod(value, 5) <> 0 or value < 0 or value > 9007199254740991 then return false; end if;
      end loop;
      if (area->>'widthCm')::numeric < 5 or (area->>'lengthCm')::numeric < 5
        or (area->>'xCm')::numeric + (area->>'widthCm')::numeric > w
        or (area->>'yCm')::numeric + (area->>'lengthCm')::numeric > l then return false; end if;
      if jsonb_array_length(area->'layers') not between 1 and 8 then return false; end if;
      for layer in select jsonb_array_elements(area->'layers') loop
        if jsonb_typeof(layer) is distinct from 'object'
          or jsonb_typeof(layer->'id') is distinct from 'string'
          or length(layer->>'id') > 128 or length(btrim(layer->>'id')) = 0 then return false; end if;
        material := layer->'material';
        if jsonb_typeof(material) is distinct from 'object'
          or jsonb_typeof(material->'id') is distinct from 'string'
          or length(material->>'id') > 128 or length(btrim(material->>'id')) = 0
          or jsonb_typeof(material->'name') is distinct from 'string'
          or length(btrim(material->>'name')) not between 1 and 100
          or jsonb_typeof(material->'notes') is distinct from 'string'
          or length(material->>'notes') > 2000
          or jsonb_typeof(material->'version') is distinct from 'number' then return false; end if;
        value := (material->>'version')::numeric;
        if value <> trunc(value) or value < 1 or value > 9007199254740991 then return false; end if;
        mode := material->>'estimateMode';
        living := coalesce(material->>'categoryCode' = 'living', false)
          or material->>'id' like 'living:%' or material->>'plantTypeId' is not null;
        if material ? 'estimateMode' and
          (jsonb_typeof(material->'estimateMode') is distinct from 'string' or mode not in ('bulk', 'sheet') or living)
          then return false; end if;
        if material ? 'defaultDepthCm' then
          if mode is distinct from 'bulk' or jsonb_typeof(material->'defaultDepthCm') is distinct from 'number' then return false; end if;
          if (material->>'defaultDepthCm')::numeric not between 0 and 9007199254740991
            or (material->>'defaultDepthCm')::numeric = 0 then return false; end if;
        end if;
        if layer ? 'depthCm' then
          if living or mode = 'sheet' or jsonb_typeof(layer->'depthCm') is distinct from 'number' then return false; end if;
          -- Pre-estimate sheet snapshots use the same starter setting as the client.
          if mode is null and (
            (lower(btrim(material->>'name')) = 'cartone' and coalesce(material->>'categoryCode', 'organic') = 'organic')
            or (lower(btrim(material->>'name')) = 'telo sintetico' and coalesce(material->>'categoryCode', 'synthetic') = 'synthetic')
          ) then return false; end if;
          value := (layer->>'depthCm')::numeric;
          if value <= 0 or value > 9007199254740991 then return false; end if;
        end if;
      end loop;
    end loop;
    if (select count(*) <> count(distinct item->>'id') from jsonb_array_elements(plan->'areas') item) then return false; end if;
    if (select count(*) <> count(distinct layers.item->>'id')
      from jsonb_array_elements(plan->'areas') as areas(item)
      cross join lateral jsonb_array_elements(areas.item->'layers') as layers(item)) then return false; end if;
    if exists (
      select 1 from jsonb_array_elements(plan->'areas') with ordinality a(item,n)
      join jsonb_array_elements(plan->'areas') with ordinality b(item,n) on a.n < b.n
      where (a.item->>'xCm')::numeric < (b.item->>'xCm')::numeric + (b.item->>'widthCm')::numeric
        and (a.item->>'xCm')::numeric + (a.item->>'widthCm')::numeric > (b.item->>'xCm')::numeric
        and (a.item->>'yCm')::numeric < (b.item->>'yCm')::numeric + (b.item->>'lengthCm')::numeric
        and (a.item->>'yCm')::numeric + (a.item->>'lengthCm')::numeric > (b.item->>'yCm')::numeric
    ) then return false; end if;
  end loop;
  return true;
end;
$$;

-- Green manure cut activities already capture the material when scheduled.
-- Capture its estimate settings at the same time for the eventual recorded layer.
create function public.myco_snapshot_cutting_estimate() returns trigger
language plpgsql set search_path = '' as $$
declare settings jsonb;
begin
  select jsonb_strip_nulls(jsonb_build_object('estimateMode', estimate_mode, 'defaultDepthCm', default_depth_cm))
  into settings from public.mulch_types
  where id::text = new.green_manure_cut#>>'{material,id}';
  if settings is not null and settings <> '{}'::jsonb then
    new.green_manure_cut := jsonb_set(new.green_manure_cut, '{material}', (new.green_manure_cut->'material') || settings);
  end if;
  return new;
end; $$;

revoke all on function public.myco_snapshot_cutting_estimate() from public, anon, authenticated;
create trigger garden_tasks_snapshot_cutting_estimate before insert on public.garden_tasks
for each row when (new.green_manure_cut is not null) execute function public.myco_snapshot_cutting_estimate();

notify pgrst, 'reload schema';
commit;
