-- Layout documents: the JSON shape of a garden and the checks of it. Nothing
-- here touches a table. The layout_changes migration reads and changes a scene.
--
-- A scene is one state of a garden:
--   { name, dimensions: { widthCm, lengthCm }, beds: [...], composters?: [...] }
-- A bed has an id, a name, a position and a size, and may carry an area plan:
--   areaPlan: { version: 6, respectAreaSpacing: false, areas: [...] }
-- An area is one of
--   rows       plants in rows, described by a pattern
--              (single, alternating or in-row)
--   broadcast  a crop or a seed mixture sown by density
--   unplanted  prepared ground
-- and may carry up to eight mulch layers. Plants, mixtures and mulch materials
-- are stored as snapshots of the catalogue entry, so a recorded garden does not
-- change when the catalogue does.
--
-- A draft document is a scene that may also hold `seedbed` (what to raise as
-- seedlings).
--
-- Every measure is in centimetres on a 5 cm grid.

-- ---------------------------------------------------------------------------
-- Validation
-- ---------------------------------------------------------------------------

-- The fields that name a crop choice: the crop and its version, with its
-- cultivar if any. A seedbed plant has only these; a plant snapshot adds its
-- family and distances, and the format chosen for it if any.
create function private.valid_crop_identity(plant jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare field text; value numeric;
begin
  if jsonb_typeof(plant) is distinct from 'object' then return false; end if;
  foreach field in array array['id','name'] loop
    if jsonb_typeof(plant->field) is distinct from 'string' or not private.valid_id(plant->>field) then return false; end if;
  end loop;
  if jsonb_typeof(plant->'typeVersion') is distinct from 'number' then return false; end if;
  value := (plant->>'typeVersion')::numeric;
  if value < 1 or value <> trunc(value) or value > private.max_safe_integer() then return false; end if;
  if plant ?| array['cultivarId','cultivarName','cultivarVersion'] then
    if jsonb_typeof(plant->'cultivarId') is distinct from 'string' or not private.valid_id(plant->>'cultivarId')
      or jsonb_typeof(plant->'cultivarName') is distinct from 'string' or not private.valid_name(plant->>'cultivarName')
      or jsonb_typeof(plant->'cultivarVersion') is distinct from 'number' then return false; end if;
    value := (plant->>'cultivarVersion')::numeric;
    if value < 1 or value <> trunc(value) or value > private.max_safe_integer() then return false; end if;
  end if;
  return true;
end; $$;

create function private.valid_plant_snapshot(plant jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare field text; value numeric;
begin
  if not private.valid_crop_identity(plant) then return false; end if;
  foreach field in array array['familyId','familyName'] loop
    if jsonb_typeof(plant->field) is distinct from 'string' or not private.valid_id(plant->>field) then return false; end if;
  end loop;
  if jsonb_typeof(plant->'familyVersion') is distinct from 'number' then return false; end if;
  value := (plant->>'familyVersion')::numeric;
  if value < 1 or value <> trunc(value) or value > private.max_safe_integer() then return false; end if;
  foreach field in array array['plantSpacingCm','rowSpacingCm'] loop
    if jsonb_typeof(plant->field)='null' then continue; end if;
    if jsonb_typeof(plant->field) is distinct from 'number' then return false; end if;
    value := (plant->>field)::numeric;
    if value <= 0 or value > private.max_safe_integer() then return false; end if;
  end loop;
  if plant ? 'borderDistanceCm' then
    if jsonb_typeof(plant->'borderDistanceCm') is distinct from 'number' then return false; end if;
    value := (plant->>'borderDistanceCm')::numeric;
    if value < 5 or value > private.max_safe_integer() or mod(value,5)<>0 then return false; end if;
  end if;
  if plant ? 'format' and (jsonb_typeof(plant->'format') is distinct from 'string'
    or not private.valid_name(plant->>'format')) then return false; end if;
  return true;
end; $$;

create function private.valid_mulch_layer(layer jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  material jsonb := layer->'material';
  mode text := material->>'estimateMode';
  living boolean;
  field text;
  value numeric;
begin
  if jsonb_typeof(layer) is distinct from 'object'
    or jsonb_typeof(layer->'id') is distinct from 'string'
    or length(layer->>'id') > 128 or length(btrim(layer->>'id')) = 0
    or jsonb_typeof(material) is distinct from 'object'
    or jsonb_typeof(material->'id') is distinct from 'string'
    or length(material->>'id') > 128 or length(btrim(material->>'id')) = 0
    or jsonb_typeof(material->'name') is distinct from 'string'
    or not private.valid_name(material->>'name')
    or jsonb_typeof(material->'notes') is distinct from 'string'
    or not private.valid_notes(material->>'notes')
    or jsonb_typeof(material->'version') is distinct from 'number' then return false; end if;
  value := (material->>'version')::numeric;
  if value <> trunc(value) or value < 1 or value > private.max_safe_integer() then return false; end if;
  foreach field in array array['categoryId', 'cropId', 'cultivarId'] loop
    if jsonb_typeof(material->field) is distinct from 'null' and material ? field
      and (jsonb_typeof(material->field) is distinct from 'string'
        or not private.valid_id(material->>field)) then return false; end if;
  end loop;
  if jsonb_typeof(material->'cultivarId') = 'string'
    and jsonb_typeof(material->'cropId') is distinct from 'string' then return false; end if;

  -- A living mulch is a plant: it has no depth and no quantity estimate.
  living := coalesce(material->>'categoryCode' = 'living', false)
    or material->>'id' like 'living:%' or material->>'cropId' is not null;
  if material ? 'estimateMode' and (jsonb_typeof(material->'estimateMode') is distinct from 'string'
    or mode not in ('bulk', 'sheet') or living) then return false; end if;
  if material ? 'defaultDepthCm' then
    if mode is distinct from 'bulk' or jsonb_typeof(material->'defaultDepthCm') is distinct from 'number' then return false; end if;
    value := (material->>'defaultDepthCm')::numeric;
    if value <= 0 or value > private.max_safe_integer() then return false; end if;
  end if;
  if layer ? 'depthCm' then
    if living or mode = 'sheet' or jsonb_typeof(layer->'depthCm') is distinct from 'number' then return false; end if;
    value := (layer->>'depthCm')::numeric;
    if value <= 0 or value > private.max_safe_integer() then return false; end if;
  end if;
  -- kg/m³ for bulk, kg/m² for sheet. A NaN arrives as null and is refused.
  if layer ? 'weightPerUnit' then
    if living or jsonb_typeof(layer->'weightPerUnit') is distinct from 'number' then return false; end if;
    value := (layer->>'weightPerUnit')::numeric;
    if value <= 0 or value > private.max_safe_integer() then return false; end if;
  end if;
  return true;
end;
$$;

create function private.valid_mixture_snapshot(mixture jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  component jsonb;
  value numeric;
  total numeric := 0;
  component_key text;
  component_keys text[] := array[]::text[];
begin
  if jsonb_typeof(mixture) is distinct from 'object'
    or jsonb_typeof(mixture->'id') is distinct from 'string' or not private.valid_id(mixture->>'id')
    or jsonb_typeof(mixture->'name') is distinct from 'string' or not private.valid_name(mixture->>'name')
    or jsonb_typeof(mixture->'notes') is distinct from 'string' or not private.valid_notes(mixture->>'notes')
    or jsonb_typeof(mixture->'version') is distinct from 'number'
    or jsonb_typeof(mixture->'components') is distinct from 'array' then return false; end if;
  value := (mixture->>'version')::numeric;
  if value < 1 or value <> trunc(value) or value > private.max_safe_integer()
    or not private.valid_mixture_size(jsonb_array_length(mixture->'components')) then return false; end if;
  for component in select jsonb_array_elements(mixture->'components') loop
    if not private.valid_plant_snapshot(component->'crop')
      or jsonb_typeof(component->'percentage') is distinct from 'number' then return false; end if;
    value := (component->>'percentage')::numeric;
    if value <= 0 or value > 100 then return false; end if;
    component_key := (component->'crop'->>'id') || ':' || coalesce(component->'crop'->>'cultivarId', '');
    if component_key = any(component_keys) then return false; end if;
    component_keys := array_append(component_keys, component_key);
    total := total + value;
  end loop;
  return private.valid_mixture_total(total);
end;
$$;

-- The plants of a rows area, one component per crop of its pattern.
create function private.pattern_components(area jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when area#>>'{pattern,kind}' = 'single' then jsonb_build_array(area->'pattern')
    else coalesce(area#>'{pattern,components}', '[]'::jsonb) end
$$;

-- The plants the first rows of an area have room for: row i, from 0, has room
-- for the count at i modulo how many there are.
create function private.plants_in_rows(p_rows numeric, counts numeric[]) returns numeric
language sql immutable set search_path = '' as $$
  select sum(c * (floor((p_rows - ord) / cardinality(counts)) + 1)) from unnest(counts) with ordinality as x(c, ord)
$$;

-- How the plants of a rows area lie: the span its rows cross, the number of
-- rows, how many plants a row has room for of each crop of the pattern, or one
-- count for an in-row pattern, whose crops share each row, and the plants of
-- all the rows. Spacings round up to 5 cm, and a missing clearance is the
-- widest border distance of the crops. An area with room for more than its
-- `maxPlants` has only so many, in fewer rows when they are automatic or would
-- be left without a plant; `row_plants` says how many go in each. The area must
-- be well formed (`pattern_row_candidates` checks it); the app computes the
-- same in `patternLayout.ts` and `plantLimit.ts`.
create function private.pattern_layout(
  area jsonb, out across_span numeric, out row_count numeric, out counts numeric[], out plants numeric
)
language plpgsql immutable set search_path = '' as $$
declare
  border numeric; steps numeric[]; along_span numeric;
  max_plants numeric := (area->>'maxPlants')::numeric; kind text := area#>>'{pattern,kind}';
  room_rows numeric; most numeric;
  across_width boolean := area->>'rowDirection' = 'width';
begin
  select max(coalesce((e#>>'{crop,borderDistanceCm}')::numeric, 15)),
    array_agg(ceil((e->>'plantSpacingCm')::numeric / 5) * 5 order by ord)
    into border, steps from jsonb_array_elements(private.pattern_components(area)) with ordinality as x(e, ord);
  along_span := (area->>case when across_width then 'widthCm' else 'lengthCm' end)::numeric
    - coalesce((area#>>array['clearancesCm', case when across_width then 'left' else 'top' end])::numeric, border)
    - coalesce((area#>>array['clearancesCm', case when across_width then 'right' else 'bottom' end])::numeric, border);
  across_span := (area->>case when across_width then 'lengthCm' else 'widthCm' end)::numeric
    - coalesce((area#>>array['clearancesCm', case when across_width then 'top' else 'left' end])::numeric, border)
    - coalesce((area#>>array['clearancesCm', case when across_width then 'bottom' else 'right' end])::numeric, border);
  row_count := coalesce((area->>'rowCount')::numeric,
    greatest(0, floor(across_span / (ceil((area->>'rowSpacingCm')::numeric / 5) * 5)) + 1));
  if kind = 'in-row' then
    counts := array[greatest(0, floor(along_span / (select max(step) from unnest(steps) step)) + 1)];
  else
    select array_agg(greatest(0, floor(along_span / step) + 1) order by ord) into counts
    from unnest(steps) with ordinality as s(step, ord);
  end if;
  plants := private.plants_in_rows(row_count, counts);
  if max_plants is null or plants <= max_plants then return; end if;
  -- An in-row pattern keeps all its crops in every row, any other one plant.
  room_rows := row_count;
  most := least(room_rows, floor(max_plants / case when kind = 'in-row' then cardinality(steps) else 1 end));
  row_count := most;
  if jsonb_typeof(area->'rowCount') is distinct from 'number' then
    -- Automatic rows are the fewest that hold the plants and are thinned out
    -- no more than the plants along them are.
    for kept in (case when kind = 'alternating' then cardinality(steps) else 1 end)..most loop
      plants := private.plants_in_rows(kept, counts);
      if plants >= max_plants and (kept - 1) * (plants - kept) >= (max_plants - kept) * (room_rows - 1) then
        row_count := kept;
        exit;
      end if;
    end loop;
  end if;
  plants := least(max_plants, private.plants_in_rows(row_count, counts));
end; $$;

-- How many plants go in one row, from 0, of an area laid out by
-- `pattern_layout`: all it has room for, or one and its share of the others.
create function private.row_plants(row_no numeric, p_rows numeric, counts numeric[], plants numeric) returns numeric
language plpgsql immutable set search_path = '' as $$
declare
  room numeric := private.plants_in_rows(p_rows, counts);
begin
  if plants >= room then return counts[mod(row_no, cardinality(counts)) + 1]; end if;
  return 1 + ceil((plants - p_rows) * (private.plants_in_rows(row_no + 1, counts) - row_no - 1) / (room - p_rows))
    - ceil((plants - p_rows) * (private.plants_in_rows(row_no, counts) - row_no) / (room - p_rows));
end; $$;

-- Number of plant positions a rows area offers, or -1 when the area or its
-- pattern is malformed. The app computes the same positions; position ids are
-- `row:component:column`.
create function private.pattern_row_candidates(area jsonb) returns numeric
language plpgsql immutable set search_path = '' as $$
declare
  pattern jsonb; components jsonb; component jsonb; plant jsonb; clearance jsonb;
  field text; side text; kind text; value numeric;
  ids text[] := array[]::text[]; n integer; i integer;
  layout record; row_count numeric; chosen_rows numeric; count numeric;
begin
  if jsonb_typeof(area) is distinct from 'object' then return -1; end if;
  pattern := area->'pattern'; kind := pattern->>'kind';
  if jsonb_typeof(pattern) is distinct from 'object' or coalesce(kind,'') not in ('single','alternating','in-row') then return -1; end if;
  if kind='single' then
    if exists(select 1 from jsonb_object_keys(pattern) k where k not in ('kind','crop','plantSpacingCm')) then return -1; end if;
    components := jsonb_build_array(pattern);
  else
    if kind='in-row' and (jsonb_typeof(pattern->'sequence') is distinct from 'string' or coalesce(pattern->>'sequence','') not in ('repeat','shifted','mirrored')) then return -1; end if;
    if exists(select 1 from jsonb_object_keys(pattern) k where k not in ('kind','components') and not (kind='in-row' and k='sequence'))
      or jsonb_typeof(pattern->'components') is distinct from 'array' then return -1; end if;
    components := pattern->'components';
    if jsonb_array_length(components) not between 2 and 8 then return -1; end if;
  end if;
  n := jsonb_array_length(components);
  for component in select jsonb_array_elements(components) loop
    if jsonb_typeof(component) is distinct from 'object' then return -1; end if;
    if kind<>'single' then
      if exists(select 1 from jsonb_object_keys(component) k where k not in ('id','crop','plantSpacingCm'))
        or jsonb_typeof(component->'id') is distinct from 'string'
        or length(btrim(component->>'id'))<1 or length(component->>'id')>128 or component->>'id'=any(ids) then return -1; end if;
      ids := array_append(ids,component->>'id');
    end if;
    plant := component->'crop';
    if not private.valid_plant_snapshot(plant) or jsonb_typeof(component->'plantSpacingCm') is distinct from 'number' then return -1; end if;
    value := (component->>'plantSpacingCm')::numeric;
    if value<=0 or value>(private.max_safe_integer() - 5) then return -1; end if;
  end loop;
  if kind<>'single' and (select count(distinct jsonb_build_array(e->'crop'->'id',e->'crop'->'cultivarId')) from jsonb_array_elements(components) e)<2 then return -1; end if;
  foreach field in array array['xCm','yCm','widthCm','lengthCm'] loop
    if jsonb_typeof(area->field) is distinct from 'number' then return -1; end if;
    value := (area->>field)::numeric;
    if value<0 or value>private.max_safe_integer() or mod(value,5)<>0 then return -1; end if;
  end loop;
  if (area->>'widthCm')::numeric<5 or (area->>'lengthCm')::numeric<5
    or coalesce(area->>'rowDirection','') not in ('width','length')
    or jsonb_typeof(area->'rowSpacingCm') is distinct from 'number' then return -1; end if;
  value := (area->>'rowSpacingCm')::numeric;
  if value<=0 or value>(private.max_safe_integer() - 5) then return -1; end if;
  if jsonb_typeof(area->'rowCount')='number' then
    chosen_rows := (area->>'rowCount')::numeric;
    if chosen_rows<1 or chosen_rows>private.max_plants_per_bed()
      or chosen_rows<>trunc(chosen_rows) then return -1; end if;
  elsif jsonb_typeof(area->'rowCount') is distinct from 'null' then return -1; end if;
  -- A maximum number of plants leaves at least one to each crop.
  if area ? 'maxPlants' then
    if jsonb_typeof(area->'maxPlants') is distinct from 'number' then return -1; end if;
    value := (area->>'maxPlants')::numeric;
    if value<n or value>private.max_plants_per_bed() or value<>trunc(value) then return -1; end if;
  end if;
  -- The turns of an area planted a part at a time, the days between them, and whether they follow
  -- each other along its shorter side.
  if area ? 'succession' then
    if jsonb_typeof(area->'succession') is distinct from 'object'
      or (area->'succession') - array['turns', 'intervalDays', 'turned'] <> '{}'::jsonb
      or jsonb_typeof(area#>'{succession,turns}') is distinct from 'number'
      or coalesce(area#>'{succession,turned}', 'true'::jsonb) <> 'true'::jsonb then return -1; end if;
    value := (area#>>'{succession,turns}')::numeric;
    if value not between 2 and 52 or value<>trunc(value) then return -1; end if;
    if (area->'succession') ? 'intervalDays' then
      if jsonb_typeof(area#>'{succession,intervalDays}') is distinct from 'number' then return -1; end if;
      value := (area#>>'{succession,intervalDays}')::numeric;
      if value not between 1 and 120 or value<>trunc(value) then return -1; end if;
    end if;
  end if;
  if area ? 'clearancesCm' then
    if jsonb_typeof(area->'clearancesCm') is distinct from 'object' then return -1; end if;
    for side,clearance in select * from jsonb_each(area->'clearancesCm') loop
      if side not in ('top','right','bottom','left') or jsonb_typeof(clearance) is distinct from 'number' then return -1; end if;
      value := clearance::numeric;
      if value<0 or value>private.max_safe_integer() or mod(value,5)<>0 then return -1; end if;
    end loop;
  end if;
  select * into layout from private.pattern_layout(area);
  row_count := layout.row_count;
  if chosen_rows is not null and chosen_rows>greatest(0,floor(layout.across_span/5)+1) then return -1; end if;
  if kind<>'single' and (row_count=0 or (kind='alternating' and row_count<n)) then return -1; end if;
  if row_count>private.max_plants_per_bed() then return -1; end if;
  if kind='in-row' then
    if layout.counts[1]<n then return -1; end if;
    return layout.plants;
  end if;
  for i in 1..n loop
    count := layout.counts[i];
    if count=0 and (kind<>'single' or chosen_rows is not null or area ? 'clearancesCm') then return -1; end if;
  end loop;
  if area ? 'clearancesCm' and row_count=0 then return -1; end if;
  return layout.plants;
exception when invalid_text_representation or numeric_value_out_of_range then return -1;
end; $$;

-- Whether two rectangles { xCm, yCm, widthCm, lengthCm } share some area;
-- touching edges do not.
create function private.overlaps(a jsonb, b jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select (a->>'xCm')::numeric < (b->>'xCm')::numeric + (b->>'widthCm')::numeric
    and (a->>'xCm')::numeric + (a->>'widthCm')::numeric > (b->>'xCm')::numeric
    and (a->>'yCm')::numeric < (b->>'yCm')::numeric + (b->>'lengthCm')::numeric
    and (a->>'yCm')::numeric + (a->>'lengthCm')::numeric > (b->>'yCm')::numeric
$$;

-- Whether a list names plant positions of a row area: unique row:crop:column names, the crop
-- one of the pattern's.
create function private.plant_positions(area jsonb, positions jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(positions) = 'array'
    and jsonb_array_length(positions) <= private.max_plants_per_bed()
    and not exists (select 1 from jsonb_array_elements(positions) p
      where case when jsonb_typeof(p) is distinct from 'string' or p #>> '{}' !~ '^[0-9]{1,6}:[0-7]:[0-9]{1,6}$' then true
        else split_part(p #>> '{}', ':', 2)::integer >= jsonb_array_length(private.pattern_components(area)) end)
    and (select count(distinct p) from jsonb_array_elements(positions) p) = jsonb_array_length(positions), false)
$$;

-- Area plans of every bed. A bed without a plan is valid, also one whose plan an earlier
-- version had: Undo of a bed's first plan, or a copy of an older layout, saves one. A bed
-- with no plan reviews as one with no areas, so nothing compares it with what came before.
create function private.valid_area_plans(beds jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  bed jsonb; plan jsonb; area jsonb; other jsonb; layer jsonb;
  field text; value numeric; bed_width numeric; bed_length numeric;
  area_ids text[]; layer_ids text[];
  amount numeric; candidates numeric; row_areas integer;
begin
  if jsonb_typeof(beds) is distinct from 'array' then return false; end if;
  for bed in select jsonb_array_elements(beds) loop
    if not (bed ? 'areaPlan') then continue; end if;
    plan := bed->'areaPlan';
    if jsonb_typeof(plan) is distinct from 'object'
      or plan->'version' is distinct from '6'::jsonb
      or plan->'respectAreaSpacing' is distinct from 'false'::jsonb
      or jsonb_typeof(plan->'areas') is distinct from 'array'
      or jsonb_typeof(bed->'widthCm') is distinct from 'number'
      or jsonb_typeof(bed->'lengthCm') is distinct from 'number' then return false; end if;
    bed_width := (bed->>'widthCm')::numeric; bed_length := (bed->>'lengthCm')::numeric;
    area_ids := array[]::text[]; layer_ids := array[]::text[]; candidates := 0; row_areas := 0;
    for area in select jsonb_array_elements(plan->'areas') loop
      if jsonb_typeof(area) is distinct from 'object'
        or jsonb_typeof(area->'id') is distinct from 'string'
        or not private.valid_id(area->>'id') or area->>'id' = any(area_ids)
        or jsonb_typeof(area->'name') is distinct from 'string' or length(area->>'name') > 100
        or coalesce(area->>'kind', '') not in ('rows', 'broadcast', 'unplanted')
        or coalesce(area->>'purpose', '') not in ('crop', 'green_manure')
        or jsonb_typeof(area->'mulch') is distinct from 'array'
        or jsonb_array_length(area->'mulch') > 8
        or coalesce(area->'mulchByLayer', 'true'::jsonb) <> 'true'::jsonb then return false; end if;

      -- Only the fields of its kind, as the app's types name them (`areaPlan.ts`).
      if area - (array['id', 'name', 'kind', 'purpose', 'mulch', 'mulchByLayer', 'xCm', 'yCm', 'widthCm', 'lengthCm']
        || case area->>'kind'
          when 'rows' then array['rowDirection', 'rowCount', 'rowSpacingCm', 'pattern', 'maxPlants', 'succession',
            'clearancesCm', 'occupiedPlantPositions', 'spentPlantPositions', 'removedPlantPositions']
          when 'broadcast' then array['sowing', 'density', 'densityUnit']
          else array['prepared'] end) <> '{}'::jsonb then return false; end if;

      -- Position: on the grid, inside the bed, not over another area.
      foreach field in array array['xCm', 'yCm', 'widthCm', 'lengthCm'] loop
        if jsonb_typeof(area->field) is distinct from 'number' then return false; end if;
        value := (area->>field)::numeric;
        if value < 0 or value > private.max_safe_integer() or mod(value, 5) <> 0 then return false; end if;
      end loop;
      if (area->>'widthCm')::numeric < 5 or (area->>'lengthCm')::numeric < 5
        or (area->>'xCm')::numeric + (area->>'widthCm')::numeric > bed_width
        or (area->>'yCm')::numeric + (area->>'lengthCm')::numeric > bed_length then return false; end if;
      for other in select jsonb_array_elements(plan->'areas') loop
        if other->>'id' = any(area_ids) and private.overlaps(area, other) then return false; end if;
      end loop;
      area_ids := array_append(area_ids, area->>'id');

      -- Mulch layer ids are unique within the bed.
      for layer in select jsonb_array_elements(area->'mulch') loop
        if not private.valid_mulch_layer(layer) or layer->>'id' = any(layer_ids) then return false; end if;
        layer_ids := array_append(layer_ids, layer->>'id');
      end loop;

      if area->>'kind' = 'rows' then
        if area->>'purpose' <> 'crop' then return false; end if;
        -- Planted positions: unique row:crop:column names, the crop one of the pattern's.
        if area ? 'occupiedPlantPositions' and not private.plant_positions(area, area->'occupiedPlantPositions') then
          return false;
        end if;
        -- Plants that died or came to the end of their cycle and still stand: among those planted.
        if area ? 'spentPlantPositions' then
          if jsonb_typeof(area->'spentPlantPositions') is distinct from 'object'
            or area->'spentPlantPositions' = '{}'::jsonb
            or not private.plant_positions(area, (select jsonb_agg(key) from jsonb_object_keys(area->'spentPlantPositions') key))
            or exists (select 1 from jsonb_each(area->'spentPlantPositions') p
              where p.value not in ('"dead"'::jsonb, '"finished"'::jsonb)
                or not coalesce(area->'occupiedPlantPositions' ? p.key, true)) then return false; end if;
        end if;
        -- Plants a draft takes out.
        if area ? 'removedPlantPositions' and (area->'removedPlantPositions' = '[]'::jsonb
          or not private.plant_positions(area, area->'removedPlantPositions')) then return false; end if;
        amount := private.pattern_row_candidates(area);
        if amount < 0 then return false; end if;
        candidates := candidates + amount; row_areas := row_areas + 1;
        if candidates > private.max_plants_per_bed() then return false; end if;
      elsif area->>'kind' = 'unplanted' then
        if area->>'purpose' <> 'crop' or area->'prepared' is distinct from 'true'::jsonb then return false; end if;
      else
        -- Broadcast: a crop for harvest, or a seed mixture as green manure.
        if jsonb_typeof(area->'density') is distinct from 'number'
          or (area->>'density')::numeric <= 0 or (area->>'density')::numeric > 1000000
          or area->>'densityUnit' is distinct from 'g_m2' then return false; end if;
        if jsonb_typeof(area->'sowing') is distinct from 'object'
          or (area->'sowing') - array['kind', area->'sowing'->>'kind'] <> '{}'::jsonb then return false; end if;
        if area->>'purpose' = 'crop' and area->'sowing'->>'kind' = 'crop' then
          if not private.valid_plant_snapshot(area->'sowing'->'crop') then return false; end if;
        elsif area->>'purpose' = 'green_manure' and area->'sowing'->>'kind' = 'mixture' then
          if not private.valid_mixture_snapshot(area->'sowing'->'mixture') then return false; end if;
        else
          return false;
        end if;
      end if;
    end loop;
    if row_areas > 0 and candidates = 0 then return false; end if;
  end loop;
  return true;
exception when invalid_text_representation or numeric_value_out_of_range then return false;
end;
$$;

-- Beds: on the grid, inside the garden, with unique ids and no overlap.
create function private.valid_beds(w bigint, l bigint, beds jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  bed jsonb;
  field text;
  value numeric;
begin
  if w is null or l is null or beds is null
    or w < 5 or l < 5 or w > private.max_safe_integer() or l > private.max_safe_integer()
    or w % 5 <> 0 or l % 5 <> 0 or jsonb_typeof(beds) is distinct from 'array' then
    return false;
  end if;
  for bed in select jsonb_array_elements(beds) loop
    if jsonb_typeof(bed) <> 'object'
      or jsonb_typeof(bed->'id') is distinct from 'string'
      or jsonb_typeof(bed->'name') is distinct from 'string'
      or length(btrim(bed->>'id')) = 0 or length(bed->>'id') > 128
      or not private.valid_name(bed->>'name') then
      return false;
    end if;
    foreach field in array array['xCm', 'yCm', 'widthCm', 'lengthCm'] loop
      if jsonb_typeof(bed->field) is distinct from 'number' then return false; end if;
      value := (bed->>field)::numeric;
      if value <> trunc(value) or mod(value, 5) <> 0
        or value < 0 or value > private.max_safe_integer() then return false; end if;
    end loop;
    if (bed->>'widthCm')::numeric < 5 or (bed->>'lengthCm')::numeric < 5
      or (bed->>'xCm')::numeric + (bed->>'widthCm')::numeric > w
      or (bed->>'yCm')::numeric + (bed->>'lengthCm')::numeric > l then
      return false;
    end if;
  end loop;
  if (select count(*) <> count(distinct item->>'id') from jsonb_array_elements(beds) item) then
    return false;
  end if;
  return not exists (
    select 1 from jsonb_array_elements(beds) with ordinality a(bed, n)
    join jsonb_array_elements(beds) with ordinality b(bed, n) on a.n < b.n
    where private.overlaps(a.bed, b.bed)
  );
end;
$$;

-- Composters: cubes or cylinders on the grid that overlap neither beds nor each other.
create function private.valid_composters(w bigint, l bigint, beds jsonb, bins jsonb) returns boolean
language plpgsql immutable set search_path = '' as $_$
declare
  bin jsonb;
  occupied jsonb := beds;
  x_cm numeric;
  y_cm numeric;
  size_cm numeric;
  height_cm numeric;
  footprint jsonb;
begin
  if bins is null then return true; end if;
  if jsonb_typeof(bins) is distinct from 'array' then return false; end if;
  for bin in select value from jsonb_array_elements(bins) loop
    if jsonb_typeof(bin) is distinct from 'object'
      or jsonb_typeof(bin->'id') is distinct from 'string'
      or (bin->>'id') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      or jsonb_typeof(bin->'name') is distinct from 'string'
      or not private.valid_name(bin->>'name')
      or jsonb_typeof(bin->'xCm') is distinct from 'number'
      or jsonb_typeof(bin->'yCm') is distinct from 'number' then
      return false;
    end if;
    if bin->>'shape'='cube' and jsonb_typeof(bin->'sideCm')='number' then
      size_cm := (bin->>'sideCm')::numeric;
    elsif bin->>'shape'='cylinder' and jsonb_typeof(bin->'radiusCm')='number'
      and jsonb_typeof(bin->'heightCm')='number' then
      size_cm := (bin->>'radiusCm')::numeric * 2;
      height_cm := (bin->>'heightCm')::numeric;
      if height_cm < 1 or height_cm > private.max_safe_integer() or height_cm <> trunc(height_cm) then return false; end if;
    else
      return false;
    end if;

    x_cm := (bin->>'xCm')::numeric;
    y_cm := (bin->>'yCm')::numeric;
    if size_cm < 5 or size_cm > private.max_safe_integer() or mod(size_cm, 5) <> 0
      or mod(x_cm, 5) <> 0 or mod(y_cm, 5) <> 0
      or greatest(abs(x_cm), abs(y_cm), abs(x_cm + size_cm), abs(y_cm + size_cm)) > private.max_safe_integer() then
      return false;
    end if;
    footprint := jsonb_build_object('id',bin->'id','xCm',x_cm,'yCm',y_cm,'widthCm',size_cm,'lengthCm',size_cm);
    if exists (
      select 1 from jsonb_array_elements(occupied) item
      where item->>'id' = bin->>'id' or private.overlaps(footprint, item)
    ) then return false; end if;
    occupied := occupied || jsonb_build_array(footprint);
  end loop;
  return true;
end;
$_$;

create function private.valid_scene(scene jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  field text; value numeric; garden_width bigint; garden_length bigint;
begin
  if jsonb_typeof(scene) is distinct from 'object'
    or jsonb_typeof(scene->'name') is distinct from 'string'
    or not private.valid_name(scene->>'name')
    or jsonb_typeof(scene->'dimensions') is distinct from 'object' then return false; end if;
  foreach field in array array['widthCm', 'lengthCm'] loop
    if jsonb_typeof(scene->'dimensions'->field) is distinct from 'number' then return false; end if;
    value := (scene->'dimensions'->>field)::numeric;
    if value < 5 or value > private.max_safe_integer() or mod(value, 5) <> 0 then return false; end if;
  end loop;
  garden_width := (scene#>>'{dimensions,widthCm}')::bigint;
  garden_length := (scene#>>'{dimensions,lengthCm}')::bigint;
  return private.valid_beds(garden_width, garden_length, scene->'beds')
    and private.valid_area_plans(scene->'beds')
    and private.valid_composters(garden_width, garden_length, scene->'beds', scene->'composters');
exception when others then return false;
end;
$$;

-- The first bed of a refused scene that overlaps a composter, with that composter: the detail of
-- the refusal, as the text of { bed, composter } with their names. Empty when none does.
create function private.composter_in_the_way(scene jsonb) returns text
language plpgsql immutable set search_path = '' as $$
declare names jsonb;
begin
  select jsonb_build_object('bed', bed->'name', 'composter', bin->'name') into names
    from jsonb_array_elements(scene->'beds') bed
    cross join jsonb_array_elements(scene->'composters') bin
    cross join lateral (select coalesce((bin->>'sideCm')::numeric, (bin->>'radiusCm')::numeric * 2) as size_cm) s
    where private.overlaps(bed, bin || jsonb_build_object('widthCm', size_cm, 'lengthCm', size_cm))
    limit 1;
  return coalesce(names::text, '');
exception when others then return '';
end;
$$;

-- Identifies a crop in the seedbed: the crop, or one of its cultivars.
create function private.seedbed_crop_key(plant jsonb) returns text
language sql immutable set search_path = '' as $$
  select (plant->>'id') || coalesce(':' || (plant->>'cultivarId'), '')
$$;

-- The `seedbed` part of a draft: `links` mark crops of a rows area to raise as
-- seedlings for transplanting, `manual` adds seeds beyond what the areas need.
create function private.valid_draft_seedbed(seedbed jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  item jsonb;
  field text;
  quantity numeric;
begin
  if jsonb_typeof(seedbed) is distinct from 'object'
    or jsonb_typeof(seedbed->'links') is distinct from 'array'
    or jsonb_typeof(seedbed->'manual') is distinct from 'array' then
    return false;
  end if;

  -- A link names a bed and an area as a layout does, and a crop key. It is
  -- always for transplanting; the planner mark, when present, says the
  -- planner also schedules the sowing.
  for item in select value from jsonb_array_elements(seedbed->'links') loop
    if jsonb_typeof(item) is distinct from 'object'
      or item - array['bedId', 'areaId', 'cropKey', 'transplantOnly', 'sowingManagedInPlanner'] <> '{}'::jsonb then
      return false;
    end if;
    foreach field in array array['bedId', 'areaId', 'cropKey'] loop
      if jsonb_typeof(item->field) is distinct from 'string' or btrim(item->>field) = ''
        or length(item->>field) > (case when field = 'cropKey' then 257 else 128 end) then return false; end if;
    end loop;
    if item->'transplantOnly' is distinct from 'true'::jsonb
      or (item ? 'sowingManagedInPlanner' and item->'sowingManagedInPlanner' is distinct from 'true'::jsonb) then
      return false;
    end if;
  end loop;

  for item in select value from jsonb_array_elements(seedbed->'manual') loop
    if not private.valid_crop_identity(item->'crop')
      or jsonb_typeof(item->'seeds') is distinct from 'number' then return false; end if;
    quantity := (item->>'seeds')::numeric;
    if quantity <> trunc(quantity) or quantity not between 1 and private.max_integer() then return false; end if;
  end loop;

  return not exists (
    select 1 from jsonb_array_elements(seedbed->'links') link
    group by link->>'bedId', link->>'areaId', link->>'cropKey' having count(*) > 1
  ) and not exists (
    select 1 from jsonb_array_elements(seedbed->'manual') entry
    group by entry #>> '{crop,id}', entry #>> '{crop,cultivarId}' having count(*) > 1
  );
end;
$$;

-- Every seedbed link of a draft points to a crop of a rows area the draft
-- still has. The app drops a link when its bed, area or crop goes.
create function private.seedbed_links_current(document jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  return not exists (
    select 1 from jsonb_array_elements(coalesce(document#>'{seedbed,links}', '[]')) link
    where not exists (
      select 1 from jsonb_array_elements(document->'beds') bed
      cross join lateral jsonb_array_elements(coalesce(bed#>'{areaPlan,areas}', '[]')) area
      cross join lateral jsonb_array_elements(private.pattern_components(area)) component
      where bed->>'id' = link->>'bedId' and area->>'id' = link->>'areaId' and area->>'kind' = 'rows'
        and private.seedbed_crop_key(component->'crop') = link->>'cropKey'));
-- A malformed document is refused by valid_scene; here it is not current either.
exception when others then return false;
end;
$$;

-- The seedbed lines frozen into a sowing or transplant activity, checked
-- against the draft they come from. A sowing's buffer is the draft's manual
-- seeds for its crop, except in a dated batch, which supplies its own.
create function private.valid_seedbed_lines(
  lines jsonb, draft jsonb, activity_type text, scope_bed text, dated_batch boolean
) returns boolean
language plpgsql immutable set search_path = '' as $$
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
  if jsonb_typeof(lines) is distinct from 'array' then return false; end if;
  if jsonb_array_length(lines) = 0 then return false; end if;
  for line in select value from jsonb_array_elements(lines) loop
    plant := line->'crop';
    if not private.valid_crop_identity(plant)
      or jsonb_typeof(line->'planned') is distinct from 'number'
      or jsonb_typeof(line->'buffer') is distinct from 'number'
      or jsonb_typeof(line->'sources') is distinct from 'array' then return false; end if;
    crop := private.seedbed_crop_key(plant);
    buffer := (line->>'buffer')::numeric;
    if buffer < 0 or buffer <> trunc(buffer) then return false; end if;
    if activity_type = 'seedbed_sowing' then
      if seen_lines @> jsonb_build_array(crop) then return false; end if;
      seen_lines := seen_lines || jsonb_build_array(crop);
      if not dated_batch and buffer <> coalesce((
        select (entry->>'seeds')::numeric from jsonb_array_elements(draft#>'{seedbed,manual}') entry
        where private.seedbed_crop_key(entry->'crop') = crop
      ),0) then return false; end if;
    elsif buffer <> 0 or jsonb_array_length(line->'sources') <> 1 then
      return false;
    end if;
    linked := 0;
    for source in select value from jsonb_array_elements(line->'sources') loop
      if jsonb_typeof(source->'bedId') is distinct from 'string' or jsonb_typeof(source->'areaId') is distinct from 'string'
        or jsonb_typeof(source->'bedName') is distinct from 'string' or length(source->>'bedName') > 100
        or jsonb_typeof(source->'areaNumber') is distinct from 'number'
        or jsonb_typeof(source->'count') is distinct from 'number'
        or (scope_bed is not null and scope_bed <> source->>'bedId') then return false; end if;
      identity := jsonb_build_object('bedId',source->>'bedId','areaId',source->>'areaId','cropKey',crop);
      if not coalesce(draft#>'{seedbed,links}' @> jsonb_build_array(identity),false)
        or seen_sources @> jsonb_build_array(identity) then return false; end if;
      if not exists (
        select 1 from jsonb_array_elements(draft->'beds') bed
        cross join lateral jsonb_array_elements(bed#>'{areaPlan,areas}') area
        cross join lateral jsonb_array_elements(private.pattern_components(area)) component
        where bed->>'id'=source->>'bedId' and area->>'id'=source->>'areaId' and area->>'kind'='rows'
          and private.seedbed_crop_key(component->'crop')=crop
      ) then return false; end if;
      source_count := (source->>'count')::numeric;
      -- A sowing may take up to a hundred seeds for each plant.
      if source_count <> trunc(source_count) or source_count not between 1
        and private.max_plants_per_bed() * (case when activity_type = 'seedbed_sowing' then 100 else 1 end)
        then return false; end if;
      linked := linked + source_count;
      seen_sources := seen_sources || jsonb_build_array(identity);
    end loop;
    if linked + buffer not between 1 and private.max_integer() or (line->>'planned')::numeric <> linked + buffer then return false; end if;
  end loop;
  return true;
end;
$$;

-- The checklist of an activity: up to 100 items of { id, text, done }.
create function private.valid_work_items(p_items jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare item jsonb; seen text[] := '{}';
begin
  if p_items is null or jsonb_typeof(p_items)<>'array' then return false; end if;
  if jsonb_array_length(p_items)>100 then return false; end if;
  for item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(item)<>'object'
      or jsonb_typeof(item->'id') is distinct from 'string'
      or not private.valid_id(item->>'id')
      or item->>'id'=any(seen)
      or jsonb_typeof(item->'text') is distinct from 'string'
      or length(btrim(item->>'text')) not between 1 and 500
      or jsonb_typeof(item->'done') is distinct from 'boolean'
      or item - array['id','text','done'] <> '{}'::jsonb then return false; end if;
    seen := array_append(seen,item->>'id');
  end loop;
  return true;
end; $$;

-- The care that a care activity carries out: { ruleId, cropIds, areaIds, step? }. `ruleId`
-- names the care rule as first written, whatever version of it each crop follows;
-- `cropIds` the crops it is done for and `areaIds` the areas of the activity's bed
-- it is done on: 1 to 200 of each, none twice; `step` is 2 for the second step of a care
-- done in two. The rule may have left the catalogue since.
create function private.valid_care_link(p_link jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare field text;
begin
  if jsonb_typeof(p_link) is distinct from 'object' or p_link - array['ruleId','cropIds','areaIds','step'] <> '{}'::jsonb
    or (p_link ? 'step' and p_link->'step' <> '2'::jsonb)
    or jsonb_typeof(p_link->'ruleId') is distinct from 'string'
    or (p_link->>'ruleId') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return false; end if;
  foreach field in array array['cropIds','areaIds'] loop
    if jsonb_typeof(p_link->field) is distinct from 'array' then return false; end if;
    if jsonb_array_length(p_link->field) not between 1 and 200
      or (select count(distinct value) from jsonb_array_elements(p_link->field))<>jsonb_array_length(p_link->field)
      or exists (select 1 from jsonb_array_elements(p_link->field) item
        where jsonb_typeof(item)<>'string' or not private.valid_id(item#>>'{}')) then return false; end if;
  end loop;
  return true;
end; $$;

-- The materials spread to feed the ground: up to 50 lines of { id, kind, name,
-- categoryId?, productId?, grams, fullDose? }. `fullDose` is what feeds a
-- demanding crop with that material alone, in grams per square metre: the share
-- of it a line gives is taken off the next dose there. A planner's line names
-- its areas, `areaIds`; a line of an activity keeps their numbers, `areas`, and
-- the ground it covers, `ground`, in garden coordinates. No area is the whole bed.
create function private.valid_amendments(p_lines jsonb, p_placed boolean) returns boolean
language plpgsql immutable set search_path = '' as $$
declare line jsonb; item jsonb; seen text[] := '{}'; field text;
begin
  if p_lines is null or jsonb_typeof(p_lines)<>'array' then return false; end if;
  if jsonb_array_length(p_lines)>50 then return false; end if;
  for line in select value from jsonb_array_elements(p_lines) loop
    if jsonb_typeof(line)<>'object'
      or line - array['id','kind','name','categoryId','productId','grams','fullDose'] - (case when p_placed
        then array['areas','ground'] else array['areaIds'] end) <> '{}'::jsonb
      or jsonb_typeof(line->'id') is distinct from 'string' or not private.valid_id(line->>'id') or line->>'id'=any(seen)
      or coalesce(line->>'kind','') not in ('compost','manure','pelleted_manure','fertilizer','soil_amendment')
      or jsonb_typeof(line->'name') is distinct from 'string' or length(btrim(line->>'name')) not between 1 and 100 then
      return false;
    end if;
    seen := array_append(seen,line->>'id');
    foreach field in array array['categoryId','productId'] loop
      if line ? field and (jsonb_typeof(line->field)<>'string' or not private.valid_id(line->>field)) then return false; end if;
    end loop;
    foreach field in array array['grams','fullDose'] loop
      if field='grams' or line ? field then
        if jsonb_typeof(line->field) is distinct from 'number' then return false; end if;
        if (line->>field)::numeric<=0 or (line->>field)::numeric>100000000 then return false; end if;
      end if;
    end loop;
    if p_placed then
      if jsonb_typeof(line->'areas') is distinct from 'array' or jsonb_typeof(line->'ground') is distinct from 'array' then
        return false;
      end if;
      if jsonb_array_length(line->'ground')<>greatest(jsonb_array_length(line->'areas'),1) then return false; end if;
      for item in select value from jsonb_array_elements(line->'areas') loop
        if jsonb_typeof(item)<>'object' or item - array['id','number'] <> '{}'::jsonb
          or jsonb_typeof(item->'id') is distinct from 'string' or length(item->>'id') not between 1 and 128
          or jsonb_typeof(item->'number') is distinct from 'number' then return false; end if;
        if (item->>'number')::numeric not between 1 and private.max_integer()
          or trunc((item->>'number')::numeric)<>(item->>'number')::numeric then return false; end if;
      end loop;
      for item in select value from jsonb_array_elements(line->'ground') loop
        if jsonb_typeof(item)<>'object' or item - array['xCm','yCm','widthCm','lengthCm'] <> '{}'::jsonb then return false; end if;
        foreach field in array array['xCm','yCm','widthCm','lengthCm'] loop
          if jsonb_typeof(item->field) is distinct from 'number' then return false; end if;
          if (item->>field)::numeric not between 0 and private.max_integer() then return false; end if;
        end loop;
      end loop;
    else
      if jsonb_typeof(line->'areaIds') is distinct from 'array' then return false; end if;
      if (select count(distinct value) from jsonb_array_elements(line->'areaIds'))<>jsonb_array_length(line->'areaIds')
        or exists (select 1 from jsonb_array_elements(line->'areaIds') area where jsonb_typeof(area)<>'string'
          or length(area#>>'{}') not between 1 and 128) then return false; end if;
    end if;
  end loop;
  return true;
end; $$;
