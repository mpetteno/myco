-- Layout documents: the JSON shape of a garden and the functions that read,
-- compare and change it. Nothing here touches a table.
--
-- A scene is one state of a garden:
--   { name, dimensions: { widthCm, lengthCm }, beds: [...], composters?: [...] }
-- A bed has an id, a name, a position and a size, and may carry an area plan:
--   areaPlan: { version: 6, respectAreaSpacing: false, areas: [...] }
-- An area is one of
--   rows       plants in rows, described by a pattern
--              (single, alternating, sections or in-row)
--   broadcast  a crop or a seed mixture sown by density
--   unplanted  prepared ground
-- and may carry up to eight mulch layers. Plants, mixtures and mulch materials
-- are stored as snapshots of the catalogue entry, so a recorded garden does not
-- change when the catalogue does.
--
-- A draft document is a scene that may also hold `seedbed` (what to raise as
-- seedlings) and `groundWork` on a bed's plan or on an area (products to apply,
-- ground to prepare). Records never store ground work.
--
-- Every measure is in centimetres on a 5 cm grid.
begin;

-- ---------------------------------------------------------------------------
-- Validation
-- ---------------------------------------------------------------------------

create function private.valid_plant_snapshot(plant jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare field text; value numeric;
begin
  if jsonb_typeof(plant) is distinct from 'object' then return false; end if;
  foreach field in array array['id','name','familyId','familyName'] loop
    if jsonb_typeof(plant->field) is distinct from 'string' or length(btrim(plant->>field)) not between 1 and 128 then return false; end if;
  end loop;
  foreach field in array array['typeVersion','familyVersion'] loop
    if jsonb_typeof(plant->field) is distinct from 'number' then return false; end if;
    value := (plant->>field)::numeric;
    if value < 1 or value <> trunc(value) or value > 9007199254740991 then return false; end if;
  end loop;
  foreach field in array array['plantSpacingCm','rowSpacingCm'] loop
    if jsonb_typeof(plant->field)='null' then continue; end if;
    if jsonb_typeof(plant->field) is distinct from 'number' then return false; end if;
    value := (plant->>field)::numeric;
    if value <= 0 or value > 9007199254740991 then return false; end if;
  end loop;
  if plant ? 'borderDistanceCm' then
    if jsonb_typeof(plant->'borderDistanceCm') is distinct from 'number' then return false; end if;
    value := (plant->>'borderDistanceCm')::numeric;
    if value < 5 or value > 9007199254740991 or mod(value,5)<>0 then return false; end if;
  end if;
  if plant ?| array['cultivarId','cultivarName','cultivarVersion'] then
    if jsonb_typeof(plant->'cultivarId') is distinct from 'string' or length(btrim(plant->>'cultivarId')) not between 1 and 128
      or jsonb_typeof(plant->'cultivarName') is distinct from 'string' or length(btrim(plant->>'cultivarName')) not between 1 and 100
      or jsonb_typeof(plant->'cultivarVersion') is distinct from 'number' then return false; end if;
    value := (plant->>'cultivarVersion')::numeric;
    if value < 1 or value <> trunc(value) or value > 9007199254740991 then return false; end if;
  end if;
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
    or length(btrim(material->>'name')) not between 1 and 100
    or jsonb_typeof(material->'notes') is distinct from 'string'
    or length(material->>'notes') > 2000
    or jsonb_typeof(material->'version') is distinct from 'number' then return false; end if;
  value := (material->>'version')::numeric;
  if value <> trunc(value) or value < 1 or value > 9007199254740991 then return false; end if;
  foreach field in array array['categoryId', 'plantTypeId', 'cultivarId'] loop
    if jsonb_typeof(material->field) is distinct from 'null' and material ? field
      and (jsonb_typeof(material->field) is distinct from 'string'
        or length(btrim(material->>field)) not between 1 and 128) then return false; end if;
  end loop;
  if jsonb_typeof(material->'cultivarId') = 'string'
    and jsonb_typeof(material->'plantTypeId') is distinct from 'string' then return false; end if;

  -- A living mulch is a plant: it has no depth and no quantity estimate.
  living := coalesce(material->>'categoryCode' = 'living', false)
    or material->>'id' like 'living:%' or material->>'plantTypeId' is not null;
  if material ? 'estimateMode' and (jsonb_typeof(material->'estimateMode') is distinct from 'string'
    or mode not in ('bulk', 'sheet') or living) then return false; end if;
  if material ? 'defaultDepthCm' then
    if mode is distinct from 'bulk' or jsonb_typeof(material->'defaultDepthCm') is distinct from 'number' then return false; end if;
    value := (material->>'defaultDepthCm')::numeric;
    if value <= 0 or value > 9007199254740991 then return false; end if;
  end if;
  if layer ? 'depthCm' then
    if living or mode = 'sheet' or jsonb_typeof(layer->'depthCm') is distinct from 'number' then return false; end if;
    -- A material saved without an estimate mode is a sheet when it is one of the
    -- two starter sheet materials; the app applies the same rule.
    if mode is null and (
      (lower(btrim(material->>'name')) = 'cartone' and coalesce(material->>'categoryCode', 'organic') = 'organic')
      or (lower(btrim(material->>'name')) = 'telo sintetico' and coalesce(material->>'categoryCode', 'synthetic') = 'synthetic')
    ) then return false; end if;
    value := (layer->>'depthCm')::numeric;
    if value <= 0 or value > 9007199254740991 then return false; end if;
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
    or jsonb_typeof(mixture->'id') is distinct from 'string' or length(btrim(mixture->>'id')) not between 1 and 128
    or jsonb_typeof(mixture->'name') is distinct from 'string' or length(btrim(mixture->>'name')) not between 1 and 100
    or jsonb_typeof(mixture->'notes') is distinct from 'string' or length(mixture->>'notes') > 2000
    or jsonb_typeof(mixture->'version') is distinct from 'number'
    or jsonb_typeof(mixture->'components') is distinct from 'array' then return false; end if;
  value := (mixture->>'version')::numeric;
  if value < 1 or value <> trunc(value) or value > 9007199254740991
    or jsonb_array_length(mixture->'components') not between 1 and 50 then return false; end if;
  for component in select jsonb_array_elements(mixture->'components') loop
    if not private.valid_plant_snapshot(component->'plant')
      or jsonb_typeof(component->'percentage') is distinct from 'number' then return false; end if;
    value := (component->>'percentage')::numeric;
    if value <= 0 or value > 100 then return false; end if;
    component_key := (component->'plant'->>'id') || ':' || coalesce(component->'plant'->>'cultivarId', '');
    if component_key = any(component_keys) then return false; end if;
    component_keys := array_append(component_keys, component_key);
    total := total + value;
  end loop;
  return abs(total - 100) <= 0.000001;
end;
$$;

-- Number of plant positions a rows area offers, or -1 when the area or its
-- pattern is malformed. The app computes the same positions; position ids are
-- `row:component:column`.
create function private.pattern_row_candidates(area jsonb) returns numeric
language plpgsql immutable set search_path = '' as $$
declare
  pattern jsonb; entries jsonb; entry jsonb; plant jsonb; clearance jsonb;
  field text; side text; kind text; value numeric; minimum numeric := 15;
  ids text[] := array[]::text[]; n integer; i integer; j integer; winner integer;
  weights numeric[] := array[]::numeric[]; steps numeric[] := array[]::numeric[];
  lengths numeric[] := array[]::numeric[]; remainders numeric[] := array[]::numeric[];
  total_weight numeric := 0; cells numeric; remaining integer;
  along_size numeric; across_size numeric; along_near numeric; along_far numeric;
  across_near numeric; across_far numeric; span numeric; row_step numeric;
  row_count numeric; chosen_rows numeric; count numeric; candidates numeric := 0;
  near_cm numeric; far_cm numeric; gap numeric;
begin
  if jsonb_typeof(area) is distinct from 'object' or area ?| array['plant','plantSpacingCm'] then return -1; end if;
  pattern := area->'pattern'; kind := pattern->>'kind';
  if jsonb_typeof(pattern) is distinct from 'object' or coalesce(kind,'') not in ('single','alternating','sections','in-row') then return -1; end if;
  if kind='single' then
    if exists(select 1 from jsonb_object_keys(pattern) k where k not in ('kind','plant','plantSpacingCm')) then return -1; end if;
    entries := jsonb_build_array(pattern);
  else
    if kind='in-row' and (jsonb_typeof(pattern->'sequence') is distinct from 'string' or coalesce(pattern->>'sequence','') not in ('repeat','shifted','mirrored')) then return -1; end if;
    if exists(select 1 from jsonb_object_keys(pattern) k where k not in ('kind','entries') and not (kind='in-row' and k='sequence'))
      or jsonb_typeof(pattern->'entries') is distinct from 'array' then return -1; end if;
    entries := pattern->'entries';
    if jsonb_array_length(entries) not between 2 and 8 then return -1; end if;
  end if;
  n := jsonb_array_length(entries); minimum := 0;
  for entry in select jsonb_array_elements(entries) loop
    if jsonb_typeof(entry) is distinct from 'object' then return -1; end if;
    if kind<>'single' then
      if exists(select 1 from jsonb_object_keys(entry) k where k not in ('id','plant','plantSpacingCm') and not (kind='sections' and k='lengthWeight'))
        or jsonb_typeof(entry->'id') is distinct from 'string'
        or length(btrim(entry->>'id'))<1 or length(entry->>'id')>128 or entry->>'id'=any(ids) then return -1; end if;
      ids := array_append(ids,entry->>'id');
    end if;
    plant := entry->'plant';
    if not private.valid_plant_snapshot(plant) or jsonb_typeof(entry->'plantSpacingCm') is distinct from 'number' then return -1; end if;
    value := (entry->>'plantSpacingCm')::numeric;
    if value<=0 or value>9007199254740986 then return -1; end if;
    steps := array_append(steps,ceil(value/5)*5);
    minimum := greatest(minimum,coalesce((plant->>'borderDistanceCm')::numeric,15));
    if kind='sections' then
      if jsonb_typeof(entry->'lengthWeight') is distinct from 'number' then return -1; end if;
      value := (entry->>'lengthWeight')::numeric;
      if value<1 or value<>trunc(value) or value>9007199254740991 then return -1; end if;
      weights := array_append(weights,value); total_weight := total_weight+value;
    end if;
  end loop;
  if kind<>'single' and (select count(distinct jsonb_build_array(e->'plant'->'id',e->'plant'->'cultivarId')) from jsonb_array_elements(entries) e)<2 then return -1; end if;
  foreach field in array array['xCm','yCm','widthCm','lengthCm'] loop
    if jsonb_typeof(area->field) is distinct from 'number' then return -1; end if;
    value := (area->>field)::numeric;
    if value<0 or value>9007199254740991 or mod(value,5)<>0 then return -1; end if;
  end loop;
  if (area->>'widthCm')::numeric<5 or (area->>'lengthCm')::numeric<5
    or coalesce(area->>'rowDirection','') not in ('width','length')
    or jsonb_typeof(area->'rowSpacingCm') is distinct from 'number' then return -1; end if;
  value := (area->>'rowSpacingCm')::numeric;
  if value<=0 or value>9007199254740986 then return -1; end if;
  row_step := ceil(value/5)*5;
  if jsonb_typeof(area->'rowCount')='number' then
    chosen_rows := (area->>'rowCount')::numeric;
    if chosen_rows<1 or chosen_rows>20000 or chosen_rows<>trunc(chosen_rows) then return -1; end if;
  elsif jsonb_typeof(area->'rowCount') is distinct from 'null' then return -1; end if;
  if area ? 'clearancesCm' then
    if jsonb_typeof(area->'clearancesCm') is distinct from 'object' then return -1; end if;
    for side,clearance in select * from jsonb_each(area->'clearancesCm') loop
      if side not in ('top','right','bottom','left') or jsonb_typeof(clearance) is distinct from 'number' then return -1; end if;
      value := clearance::numeric;
      if value<minimum or value>9007199254740991 or mod(value,5)<>0 then return -1; end if;
    end loop;
  end if;
  if area->>'rowDirection'='width' then
    along_size := (area->>'widthCm')::numeric; across_size := (area->>'lengthCm')::numeric;
    along_near := coalesce((area#>>'{clearancesCm,left}')::numeric,minimum); along_far := coalesce((area#>>'{clearancesCm,right}')::numeric,minimum);
    across_near := coalesce((area#>>'{clearancesCm,top}')::numeric,minimum); across_far := coalesce((area#>>'{clearancesCm,bottom}')::numeric,minimum);
  else
    along_size := (area->>'lengthCm')::numeric; across_size := (area->>'widthCm')::numeric;
    along_near := coalesce((area#>>'{clearancesCm,top}')::numeric,minimum); along_far := coalesce((area#>>'{clearancesCm,bottom}')::numeric,minimum);
    across_near := coalesce((area#>>'{clearancesCm,left}')::numeric,minimum); across_far := coalesce((area#>>'{clearancesCm,right}')::numeric,minimum);
  end if;
  span := across_size-across_near-across_far;
  row_count := coalesce(chosen_rows,greatest(0,floor(span/row_step)+1));
  if chosen_rows is not null and chosen_rows>greatest(0,floor(span/5)+1) then return -1; end if;
  if kind<>'single' and (row_count=0 or (kind='alternating' and row_count<n)) then return -1; end if;
  if row_count>20000 then return -1; end if;
  if kind='in-row' then
    select max(step) into gap from unnest(steps) step;
    count := greatest(0,floor((along_size-along_near-along_far)/gap)+1);
    if count<n then return -1; end if;
    return count*row_count;
  end if;
  if kind='sections' then
    cells := along_size/5;
    for i in 1..n loop
      lengths := array_append(lengths,div(cells*weights[i],total_weight));
      remainders := array_append(remainders,mod(cells*weights[i],total_weight));
    end loop;
    remaining := (cells-(select sum(v) from unnest(lengths) v))::integer;
    for j in 1..remaining loop
      winner := 1;
      for i in 2..n loop if remainders[i]>remainders[winner] then winner := i; end if; end loop;
      lengths[winner] := lengths[winner]+1; remainders[winner] := -1;
    end loop;
  end if;
  for i in 1..n loop
    if kind='sections' then
      if lengths[i]=0 then return -1; end if;
      near_cm := along_near; far_cm := along_far;
      if i>1 then gap := greatest(steps[i-1],steps[i]); near_cm := gap-floor(gap/10)*5; end if;
      if i<n then gap := greatest(steps[i],steps[i+1]); far_cm := floor(gap/10)*5; end if;
      span := lengths[i]*5-near_cm-far_cm;
    else span := along_size-along_near-along_far;
    end if;
    count := greatest(0,floor(span/steps[i])+1);
    if count=0 and (kind<>'single' or chosen_rows is not null or area ? 'clearancesCm') then return -1; end if;
    if kind='alternating' then candidates := candidates+count*(floor((row_count-i)/n)+1);
    else candidates := candidates+count*row_count; end if;
  end loop;
  if area ? 'clearancesCm' and row_count=0 then return -1; end if;
  return candidates;
exception when invalid_text_representation or numeric_value_out_of_range then return -1;
end; $$;

-- The plants of a rows area, one entry per crop of its pattern.
create function private.pattern_entries(area jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when area#>>'{pattern,kind}' = 'single' then jsonb_build_array(area->'pattern')
    else coalesce(area#>'{pattern,entries}', '[]'::jsonb) end
$$;

-- Area plans of every bed. A bed without a plan is valid.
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
    if bed ? 'plantingPlan' or bed ? 'mulchPlan' then return false; end if;
    if not (bed ? 'areaPlan') then continue; end if;
    plan := bed->'areaPlan';
    if jsonb_typeof(plan) is distinct from 'object'
      or plan->'version' is distinct from '6'::jsonb
      or plan->'respectAreaSpacing' is distinct from 'false'::jsonb
      or jsonb_typeof(plan->'areas') is distinct from 'array'
      or jsonb_typeof(bed->'widthCm') is distinct from 'number'
      or jsonb_typeof(bed->'lengthCm') is distinct from 'number' then return false; end if;
    if jsonb_array_length(plan->'areas') > 12 then return false; end if;
    bed_width := (bed->>'widthCm')::numeric; bed_length := (bed->>'lengthCm')::numeric;
    area_ids := array[]::text[]; layer_ids := array[]::text[]; candidates := 0; row_areas := 0;
    for area in select jsonb_array_elements(plan->'areas') loop
      if jsonb_typeof(area) is distinct from 'object'
        or jsonb_typeof(area->'id') is distinct from 'string'
        or length(btrim(area->>'id')) not between 1 and 128 or area->>'id' = any(area_ids)
        or jsonb_typeof(area->'name') is distinct from 'string' or length(area->>'name') > 100
        or coalesce(area->>'kind', '') not in ('rows', 'broadcast', 'unplanted')
        or coalesce(area->>'purpose', '') not in ('crop', 'green_manure')
        or jsonb_typeof(area->'mulch') is distinct from 'array'
        or jsonb_array_length(area->'mulch') > 8 then return false; end if;

      -- Position: on the grid, inside the bed, not over another area.
      foreach field in array array['xCm', 'yCm', 'widthCm', 'lengthCm'] loop
        if jsonb_typeof(area->field) is distinct from 'number' then return false; end if;
        value := (area->>field)::numeric;
        if value < 0 or value > 9007199254740991 or mod(value, 5) <> 0 then return false; end if;
      end loop;
      if (area->>'widthCm')::numeric < 5 or (area->>'lengthCm')::numeric < 5
        or (area->>'xCm')::numeric + (area->>'widthCm')::numeric > bed_width
        or (area->>'yCm')::numeric + (area->>'lengthCm')::numeric > bed_length then return false; end if;
      for other in select jsonb_array_elements(plan->'areas') loop
        if other->>'id' = any(area_ids)
          and (area->>'xCm')::numeric < (other->>'xCm')::numeric + (other->>'widthCm')::numeric
          and (area->>'xCm')::numeric + (area->>'widthCm')::numeric > (other->>'xCm')::numeric
          and (area->>'yCm')::numeric < (other->>'yCm')::numeric + (other->>'lengthCm')::numeric
          and (area->>'yCm')::numeric + (area->>'lengthCm')::numeric > (other->>'yCm')::numeric then return false; end if;
      end loop;
      area_ids := array_append(area_ids, area->>'id');

      -- Mulch layer ids are unique within the bed.
      for layer in select jsonb_array_elements(area->'mulch') loop
        if not private.valid_mulch_layer(layer) or layer->>'id' = any(layer_ids) then return false; end if;
        layer_ids := array_append(layer_ids, layer->>'id');
      end loop;

      if area ? 'clearancesCm' and area->>'kind' <> 'rows' then return false; end if;
      if area->>'kind' = 'rows' then
        if area->>'purpose' <> 'crop' then return false; end if;
        amount := private.pattern_row_candidates(area);
        if amount < 0 then return false; end if;
        candidates := candidates + amount; row_areas := row_areas + 1;
        if candidates > 20000 then return false; end if;
      elsif area ? 'pattern' then
        return false;
      elsif area->>'kind' = 'unplanted' then
        if area->>'purpose' <> 'crop' or area->'prepared' is distinct from 'true'::jsonb then return false; end if;
      else
        -- Broadcast: a crop for harvest, or a seed mixture as green manure.
        if jsonb_typeof(area->'density') is distinct from 'number'
          or (area->>'density')::numeric <= 0 or (area->>'density')::numeric > 1000000
          or area->>'densityUnit' is distinct from 'g_m2' then return false; end if;
        if area->>'purpose' = 'crop' and area->'sowing'->>'kind' = 'crop' then
          if not private.valid_plant_snapshot(area->'sowing'->'plant') then return false; end if;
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
    or w < 5 or l < 5 or w > 9007199254740991 or l > 9007199254740991
    or w % 5 <> 0 or l % 5 <> 0 or jsonb_typeof(beds) is distinct from 'array' then
    return false;
  end if;
  for bed in select jsonb_array_elements(beds) loop
    if jsonb_typeof(bed) <> 'object'
      or jsonb_typeof(bed->'id') is distinct from 'string'
      or jsonb_typeof(bed->'name') is distinct from 'string'
      or length(btrim(bed->>'id')) = 0 or length(btrim(bed->>'name')) = 0 then
      return false;
    end if;
    foreach field in array array['xCm', 'yCm', 'widthCm', 'lengthCm'] loop
      if jsonb_typeof(bed->field) is distinct from 'number' then return false; end if;
      value := (bed->>field)::numeric;
      if value <> trunc(value) or mod(value, 5) <> 0
        or value < 0 or value > 9007199254740991 then return false; end if;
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
    where (a.bed->>'xCm')::numeric < (b.bed->>'xCm')::numeric + (b.bed->>'widthCm')::numeric
      and (a.bed->>'xCm')::numeric + (a.bed->>'widthCm')::numeric > (b.bed->>'xCm')::numeric
      and (a.bed->>'yCm')::numeric < (b.bed->>'yCm')::numeric + (b.bed->>'lengthCm')::numeric
      and (a.bed->>'yCm')::numeric + (a.bed->>'lengthCm')::numeric > (b.bed->>'yCm')::numeric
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
begin
  if bins is null then return true; end if;
  if jsonb_typeof(bins) is distinct from 'array' then return false; end if;
  for bin in select value from jsonb_array_elements(bins) loop
    if jsonb_typeof(bin) is distinct from 'object'
      or jsonb_typeof(bin->'id') is distinct from 'string'
      or (bin->>'id') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      or jsonb_typeof(bin->'name') is distinct from 'string'
      or length(btrim(bin->>'name')) not between 1 and 100
      or jsonb_typeof(bin->'xCm') is distinct from 'number'
      or jsonb_typeof(bin->'yCm') is distinct from 'number'
      or bin ?| array['areaPlan','plantingPlan','mulchPlan'] then
      return false;
    end if;
    if bin->>'shape'='cube' and jsonb_typeof(bin->'sideCm')='number' then
      size_cm := (bin->>'sideCm')::numeric;
    elsif bin->>'shape'='cylinder' and jsonb_typeof(bin->'radiusCm')='number'
      and jsonb_typeof(bin->'heightCm')='number' then
      size_cm := (bin->>'radiusCm')::numeric * 2;
      height_cm := (bin->>'heightCm')::numeric;
      if height_cm < 1 or height_cm > 9007199254740991 or height_cm <> trunc(height_cm) then return false; end if;
    else
      return false;
    end if;

    x_cm := (bin->>'xCm')::numeric;
    y_cm := (bin->>'yCm')::numeric;
    if size_cm < 5 or size_cm > 9007199254740991 or mod(size_cm, 5) <> 0
      or mod(x_cm, 5) <> 0 or mod(y_cm, 5) <> 0
      or greatest(abs(x_cm), abs(y_cm), abs(x_cm + size_cm), abs(y_cm + size_cm)) > 9007199254740991 then
      return false;
    end if;
    if exists (
      select 1
      from jsonb_array_elements(occupied) item
      where item->>'id' = bin->>'id' or (
        x_cm < (item->>'xCm')::numeric + (item->>'widthCm')::numeric
        and x_cm + size_cm > (item->>'xCm')::numeric
        and y_cm < (item->>'yCm')::numeric + (item->>'lengthCm')::numeric
        and y_cm + size_cm > (item->>'yCm')::numeric
      )
    ) then return false; end if;
    occupied := occupied || jsonb_build_array(jsonb_build_object(
      'id',bin->'id','xCm',x_cm,'yCm',y_cm,'widthCm',size_cm,'lengthCm',size_cm));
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
    or length(btrim(scene->>'name')) not between 1 and 100
    or jsonb_typeof(scene->'dimensions') is distinct from 'object' then return false; end if;
  foreach field in array array['widthCm', 'lengthCm'] loop
    if jsonb_typeof(scene->'dimensions'->field) is distinct from 'number' then return false; end if;
    value := (scene->'dimensions'->>field)::numeric;
    if value < 5 or value > 9007199254740991 or mod(value, 5) <> 0 then return false; end if;
  end loop;
  garden_width := (scene#>>'{dimensions,widthCm}')::bigint;
  garden_length := (scene#>>'{dimensions,lengthCm}')::bigint;
  return private.valid_beds(garden_width, garden_length, scene->'beds')
    and private.valid_area_plans(scene->'beds')
    and private.valid_composters(garden_width, garden_length, scene->'beds', scene->'composters');
exception when others then return false;
end;
$$;

-- Ground work rows of a bed plan or, with `area`, of an area. Only an area can
-- receive a product.
create function private.valid_ground_work(rows jsonb, area boolean) returns boolean
language plpgsql immutable set search_path = '' as $$
declare item jsonb; row_id uuid; ids uuid[] := '{}'; dose jsonb; amount numeric;
begin
  if rows is null then return true; end if;
  if jsonb_typeof(rows) is distinct from 'array' or jsonb_array_length(rows)>100 then return false; end if;
  for item in select value from jsonb_array_elements(rows) loop
    row_id := (item->>'id')::uuid;
    if row_id is null or row_id=any(ids)
      or jsonb_typeof(item->'title') is distinct from 'string' or length(btrim(item->>'title')) not between 1 and 120
      or jsonb_typeof(item->'notes') is distinct from 'string' or length(item->>'notes')>2000
      or coalesce(item->>'type','') not in ('apply_product','prepare_ground') then return false; end if;
    ids := array_append(ids,row_id);
    if item->>'type'='apply_product' then
      dose := item->'dose'; amount := (dose->>'amount')::numeric;
      if not area or (item->>'productId')::uuid is null or jsonb_typeof(dose->'amount') is distinct from 'number'
        or amount<=0 or amount>9007199254740991 or coalesce(dose->>'unit','') not in ('g','kg','mL','L')
        or coalesce(dose->>'basis','') not in ('fixed','area')
        or (item ? 'preparation' and (jsonb_typeof(item->'preparation') is distinct from 'string'
          or length(item->>'preparation')>2000)) then return false; end if;
    end if;
  end loop;
  return true;
exception when invalid_text_representation or numeric_value_out_of_range then return false;
end; $$;

-- Ground work of a whole draft: valid rows with ids unique across the draft.
create function private.valid_draft_ground_work(document jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare bed jsonb; area jsonb; ids uuid[];
begin
  for bed in select value from jsonb_array_elements(document->'beds') loop
    if not private.valid_ground_work(bed#>'{areaPlan,groundWork}',false) then return false; end if;
    for area in select value from jsonb_array_elements(bed#>'{areaPlan,areas}') loop
      if not private.valid_ground_work(area->'groundWork',true) then return false; end if;
    end loop;
  end loop;
  select array_agg((job->>'id')::uuid) into ids from jsonb_array_elements(document->'beds') b
    cross join lateral (
      select value as job from jsonb_array_elements(b#>'{areaPlan,groundWork}')
      union all
      select j from jsonb_array_elements(b#>'{areaPlan,areas}') a cross join lateral jsonb_array_elements(a->'groundWork') j
    ) jobs;
  return coalesce(cardinality(ids),0)=(select count(distinct value) from unnest(ids) value);
end; $$;

-- Identifies a crop in the seedbed: the plant type, or one of its cultivars.
create function private.seedbed_crop_key(plant jsonb) returns text
language sql immutable set search_path = '' as $$
  select (plant->>'id') || coalesce(':' || (plant->>'cultivarId'), '')
$$;

-- The `seedbed` part of a draft: `links` mark crops of a rows area to raise as
-- seedlings, `manual` adds seeds beyond what the areas need.
create function private.valid_draft_seedbed(seedbed jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  item jsonb;
  plant jsonb;
  field text;
  quantity numeric;
begin
  if jsonb_typeof(seedbed) is distinct from 'object'
    or jsonb_typeof(seedbed->'links') is distinct from 'array'
    or jsonb_typeof(seedbed->'manual') is distinct from 'array' then
    return false;
  end if;

  for item in select value from jsonb_array_elements(seedbed->'links') loop
    foreach field in array array['bedId', 'areaId', 'cropKey'] loop
      if jsonb_typeof(item->field) is distinct from 'string' or btrim(item->>field) = ''
        or length(item->>field) > 257 then return false; end if;
    end loop;
    if item ? 'sowTarget' then
      if jsonb_typeof(item->'sowTarget') is distinct from 'number' then return false; end if;
      quantity := (item->>'sowTarget')::numeric;
      if quantity <> trunc(quantity) or quantity not between 1 and 20000 then return false; end if;
    end if;
    if item ? 'sowCount' then
      if jsonb_typeof(item->'sowCount') is distinct from 'number' then return false; end if;
      quantity := (item->>'sowCount')::numeric;
      if quantity <> trunc(quantity) or quantity not between 1 and 2000000 then return false; end if;
    end if;
  end loop;

  for item in select value from jsonb_array_elements(seedbed->'manual') loop
    plant := item->'plant';
    foreach field in array array['id', 'name'] loop
      if jsonb_typeof(plant->field) is distinct from 'string' or btrim(plant->>field) = ''
        or length(plant->>field) > 257 then return false; end if;
    end loop;
    if jsonb_typeof(plant->'typeVersion') is distinct from 'number'
      or jsonb_typeof(item->'seeds') is distinct from 'number' then return false; end if;
    quantity := (plant->>'typeVersion')::numeric;
    if quantity <> trunc(quantity) or quantity not between 1 and 9007199254740991 then return false; end if;
    quantity := (item->>'seeds')::numeric;
    if quantity <> trunc(quantity) or quantity not between 1 and 2147483647 then return false; end if;
    if plant ?| array['cultivarId', 'cultivarName', 'cultivarVersion'] then
      foreach field in array array['cultivarId', 'cultivarName'] loop
        if jsonb_typeof(plant->field) is distinct from 'string' or btrim(plant->>field) = ''
          or length(plant->>field) > 257 then return false; end if;
      end loop;
      if jsonb_typeof(plant->'cultivarVersion') is distinct from 'number' then return false; end if;
      quantity := (plant->>'cultivarVersion')::numeric;
      if quantity <> trunc(quantity) or quantity not between 1 and 9007199254740991 then return false; end if;
    end if;
  end loop;

  return not exists (
    select 1 from jsonb_array_elements(seedbed->'links') link
    group by link->>'bedId', link->>'areaId', link->>'cropKey' having count(*) > 1
  ) and not exists (
    select 1 from jsonb_array_elements(seedbed->'manual') entry
    group by entry #>> '{plant,id}', entry #>> '{plant,cultivarId}' having count(*) > 1
  );
end;
$$;

-- The seedbed lines frozen into a sowing or transplant activity, checked
-- against the draft they come from.
create function private.valid_seedbed_plan(entries jsonb, draft jsonb, activity_type text, scope_bed text) returns boolean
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
  if jsonb_typeof(entries) is distinct from 'array' then return false; end if;
  if jsonb_array_length(entries) = 0 then return false; end if;
  for line in select value from jsonb_array_elements(entries) loop
    plant := line->'plant';
    if not private.valid_draft_seedbed(jsonb_build_object('links','[]'::jsonb,
      'manual',jsonb_build_array(jsonb_build_object('plant',plant,'seeds',1))))
      or jsonb_typeof(line->'planned') is distinct from 'number'
      or jsonb_typeof(line->'buffer') is distinct from 'number'
      or jsonb_typeof(line->'sources') is distinct from 'array' then return false; end if;
    crop := private.seedbed_crop_key(plant);
    buffer := (line->>'buffer')::numeric;
    if activity_type = 'seedbed_sowing' then
      if seen_lines @> jsonb_build_array(crop) then return false; end if;
      seen_lines := seen_lines || jsonb_build_array(crop);
      if buffer <> coalesce((
        select (entry->>'seeds')::numeric from jsonb_array_elements(draft#>'{seedbed,manual}') entry
        where private.seedbed_crop_key(entry->'plant') = crop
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
        cross join lateral jsonb_array_elements(bed#>'{areaPlan,areas}') area
        cross join lateral jsonb_array_elements(private.pattern_entries(area)) entry
        where bed->>'id'=source->>'bedId' and area->>'id'=source->>'areaId' and area->>'kind'='rows'
          and private.seedbed_crop_key(entry->'plant')=crop
      ) then return false; end if;
      source_count := (source->>'count')::numeric;
      if source_count <> trunc(source_count) or source_count not between 1
        and (case when activity_type = 'seedbed_sowing' then 2000000 else 20000 end) then return false; end if;
      linked := linked + source_count;
      seen_sources := seen_sources || jsonb_build_array(identity);
    end loop;
    if linked + buffer not between 1 and 2147483647 or (line->>'planned')::numeric <> linked + buffer then return false; end if;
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
      or length(btrim(item->>'id')) not between 1 and 128
      or item->>'id'=any(seen)
      or jsonb_typeof(item->'text') is distinct from 'string'
      or length(btrim(item->>'text')) not between 1 and 500
      or jsonb_typeof(item->'done') is distinct from 'boolean'
      or item - array['id','text','done'] <> '{}'::jsonb then return false; end if;
    seen := array_append(seen,item->>'id');
  end loop;
  return true;
end; $$;

-- ---------------------------------------------------------------------------
-- Reading a scene
-- ---------------------------------------------------------------------------

create function private.scene_bed(scene jsonb, bed_id text) returns jsonb
language sql immutable set search_path = '' as $$
  select bed from jsonb_array_elements(scene->'beds') bed where bed->>'id' = bed_id
$$;

create function private.bed_areas(bed jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(bed#>'{areaPlan,areas}', '[]'::jsonb)
$$;

-- Position and size of a bed or an area.
create function private.bounds(item jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when item is not null then jsonb_build_object('xCm', item->'xCm', 'yCm', item->'yCm',
    'widthCm', item->'widthCm', 'lengthCm', item->'lengthCm') end
$$;

-- Footprint of a bed, or of one of its areas, in garden coordinates.
create function private.ground_footprint(bed jsonb, area jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when bed is null then null when area is null then private.bounds(bed)
    else jsonb_build_object('xCm', (bed->>'xCm')::bigint + (area->>'xCm')::bigint,
      'yCm', (bed->>'yCm')::bigint + (area->>'yCm')::bigint,
      'widthCm', area->'widthCm', 'lengthCm', area->'lengthCm') end
$$;

-- What grows in an area: everything but its identity, position and mulch.
-- Null for unplanted ground.
create function private.area_crop(area jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when area->>'kind' in ('rows', 'broadcast') then area -
    array['id', 'name', 'xCm', 'yCm', 'widthCm', 'lengthCm', 'mulch', 'prepared'] end
$$;

create function private.clear_crop(area jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select (area - array(select jsonb_object_keys(private.area_crop(area))))
    || jsonb_build_object('kind', 'unplanted', 'purpose', 'crop', 'prepared', true)
$$;

-- A crop without its transplant progress, for comparing with a planned crop.
create function private.position_crop(crop jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select crop - array['pendingTransplantCropKeys', 'occupiedPlantPositions']
$$;

-- Every plant position of a rows area with the crop that belongs there.
create function private.transplant_positions(area jsonb) returns table(position_id text, crop_key text)
language plpgsql immutable set search_path = '' as $$
declare
  pattern jsonb := area->'pattern'; kind text := pattern->>'kind';
  entries jsonb; steps numeric[]; weights numeric[]; lengths numeric[]; remainders numeric[];
  counts integer[] := '{}';
  minimum numeric; along_size numeric; along_near numeric; along_far numeric; across_span numeric;
  rows integer; n integer; row_no integer; column_no integer; component integer;
  span numeric; section_near numeric; section_far numeric; gap numeric;
  cells numeric; total_weight numeric; remaining integer; winner integer;
begin
  if coalesce(private.pattern_row_candidates(area),0) not between 1 and 20000 then return; end if;
  entries := case when kind='single' then jsonb_build_array(pattern) else pattern->'entries' end;
  n := jsonb_array_length(entries);
  select max(coalesce((e#>>'{plant,borderDistanceCm}')::numeric,15)),
    array_agg(ceil((e->>'plantSpacingCm')::numeric/5)*5 order by ord),
    array_agg((e->>'lengthWeight')::numeric order by ord)
    into minimum,steps,weights from jsonb_array_elements(entries) with ordinality as x(e,ord);
  if area->>'rowDirection'='width' then
    along_size := (area->>'widthCm')::numeric;
    along_near := coalesce((area#>>'{clearancesCm,left}')::numeric,minimum);
    along_far := coalesce((area#>>'{clearancesCm,right}')::numeric,minimum);
    across_span := (area->>'lengthCm')::numeric
      - coalesce((area#>>'{clearancesCm,top}')::numeric,minimum)
      - coalesce((area#>>'{clearancesCm,bottom}')::numeric,minimum);
  else
    along_size := (area->>'lengthCm')::numeric;
    along_near := coalesce((area#>>'{clearancesCm,top}')::numeric,minimum);
    along_far := coalesce((area#>>'{clearancesCm,bottom}')::numeric,minimum);
    across_span := (area->>'widthCm')::numeric
      - coalesce((area#>>'{clearancesCm,left}')::numeric,minimum)
      - coalesce((area#>>'{clearancesCm,right}')::numeric,minimum);
  end if;
  rows := coalesce((area->>'rowCount')::integer,
    greatest(0,floor(across_span/(ceil((area->>'rowSpacingCm')::numeric/5)*5))+1)::integer);
  if kind='in-row' then
    select max(step) into gap from unnest(steps) step;
    counts := array[floor((along_size-along_near-along_far)/gap)::integer+1];
  elsif kind='sections' then
    cells := along_size/5;
    select sum(weight) into total_weight from unnest(weights) weight;
    select array_agg(div(cells*weight,total_weight) order by ord),
      array_agg(mod(cells*weight,total_weight) order by ord)
      into lengths,remainders from unnest(weights) with ordinality as w(weight,ord);
    remaining := (cells-(select sum(part) from unnest(lengths) part))::integer;
    for i in 1..remaining loop
      select ord::integer into winner from unnest(remainders) with ordinality as r(remainder,ord)
        order by remainder desc,ord limit 1;
      lengths[winner] := lengths[winner]+1;
      remainders[winner] := -1;
    end loop;
    for i in 1..n loop
      section_near := along_near;
      section_far := along_far;
      if i>1 then
        gap := greatest(steps[i-1],steps[i]);
        section_near := gap-floor(gap/10)*5;
      end if;
      if i<n then
        gap := greatest(steps[i],steps[i+1]);
        section_far := floor(gap/10)*5;
      end if;
      span := lengths[i]*5-section_near-section_far;
      counts := array_append(counts,floor(span/steps[i])::integer+1);
    end loop;
  else
    select array_agg(floor((along_size-along_near-along_far)/step)::integer+1 order by ord)
      into counts from unnest(steps) with ordinality as s(step,ord);
  end if;
  for row_no in 0..rows-1 loop
    if kind='in-row' then
      for column_no in 0..counts[1]-1 loop
        component := case when pattern->>'sequence'='shifted' then (column_no+row_no)%n
          when pattern->>'sequence'='mirrored' and row_no%2=1 then n-1-column_no%n else column_no%n end;
        position_id := concat(row_no,':',component,':',column_no);
        crop_key := private.seedbed_crop_key(entries->component->'plant');
        return next;
      end loop;
    else
      for i in 1..n loop
        if kind='alternating' and row_no%n<>i-1 then continue; end if;
        crop_key := private.seedbed_crop_key((entries->(i-1))->'plant');
        for column_no in 0..counts[i]-1 loop
          position_id := concat(row_no,':',i-1,':',column_no);
          return next;
        end loop;
      end loop;
    end if;
  end loop;
end; $$;

-- Positions of an area that hold a plant of the given crop. An area without
-- `occupiedPlantPositions` is fully planted, except for the crops still waiting
-- in `pendingTransplantCropKeys`.
create function private.occupied_positions(area jsonb, target_crop jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when private.position_crop(private.area_crop(area)) is distinct from target_crop then '[]'::jsonb
    when area ? 'occupiedPlantPositions' then area->'occupiedPlantPositions'
    else coalesce((select jsonb_agg(p.position_id order by p.position_id)
      from private.transplant_positions(area) p
      where not coalesce(area->'pendingTransplantCropKeys' ? p.crop_key, false)), '[]'::jsonb) end
$$;

-- The garden before anything is recorded.
create function private.empty_scene(garden public.gardens) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('name', garden.name, 'dimensions',
    jsonb_build_object('widthCm', garden.width_cm, 'lengthCm', garden.length_cm), 'beds', '[]'::jsonb)
$$;

-- A scene with one bed replaced by the bed of the same id in `document`; the
-- garden grows when the bed needs the room. Used to record a single bed.
create function private.scene_with_bed(base jsonb, document jsonb, bed_id text) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  target jsonb := private.scene_bed(document, bed_id);
  beds jsonb;
  result jsonb := coalesce(base, jsonb_build_object('name', document->'name',
    'dimensions', document->'dimensions', 'beds', '[]'::jsonb));
begin
  if target is null then return result; end if;
  select coalesce(jsonb_agg(item order by n), '[]'::jsonb) into beds
  from jsonb_array_elements(result->'beds') with ordinality as b(item, n) where item->>'id' <> bed_id;
  result := jsonb_set(result, '{beds}', beds || jsonb_build_array(target));
  result := jsonb_set(result, '{dimensions,widthCm}', to_jsonb(greatest(
    (result#>>'{dimensions,widthCm}')::numeric, (target->>'xCm')::numeric + (target->>'widthCm')::numeric)));
  return jsonb_set(result, '{dimensions,lengthCm}', to_jsonb(greatest(
    (result#>>'{dimensions,lengthCm}')::numeric, (target->>'yCm')::numeric + (target->>'lengthCm')::numeric)));
end;
$$;

-- A document without the ground work of its beds and areas.
create function private.strip_ground_work(document jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(document->'beds') = 'array' then jsonb_set(document, '{beds}', coalesce((
    select jsonb_agg(case when jsonb_typeof(bed#>'{areaPlan,areas}') = 'array' then
      jsonb_set(bed #- '{areaPlan,groundWork}', '{areaPlan,areas}', coalesce((
        select jsonb_agg(area - 'groundWork' order by ai)
        from jsonb_array_elements(bed#>'{areaPlan,areas}') with ordinality as a(area, ai)
      ), '[]'::jsonb)) else bed end order by bi)
    from jsonb_array_elements(document->'beds') with ordinality as b(bed, bi)
  ), '[]'::jsonb)) else document end
$$;

-- ---------------------------------------------------------------------------
-- Changes: the difference between two scenes, and applying it
-- ---------------------------------------------------------------------------
--
-- A change is { facet, bed, area, before, after, bounds }. `before` is what the
-- change expects to find, so a change no longer applies once the garden has
-- moved on. Facets:
--   garden                 the garden's dimensions
--   bed                    a bed without its plan; null `after` removes the bed
--   area                   an area's position and size; null `after` removes it
--   prepare-area           a resize that clears the area's crop
--   crop                   what grows in an area
--   mulch                  an area's mulch layers
--   transplant-crop        one crop of a mixed area, planted while the others wait
--   transplant-positions   some positions of a crop, planted as a dated batch
--   green-manure-cut       placeholder; resolved when the cut is recorded

create function private.change(facet text, bed_id text, area_id text, old_value jsonb, new_value jsonb, bounds jsonb default null) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_array(jsonb_build_object('facet', facet, 'bed', bed_id, 'area', area_id,
    'before', old_value, 'after', new_value, 'bounds', bounds))
$$;

-- `items` with the element of the given id replaced, removed (null
-- replacement) or appended.
create function private.replace_by_id(items jsonb, id text, replacement jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(value order by n), '[]') || case
    when replacement is not null and not coalesce(bool_or(found), false) then jsonb_build_array(replacement) else '[]' end
  from (select case when value->>'id' = id then replacement else value end as value, n, value->>'id' = id as found
    from jsonb_array_elements(items) with ordinality as a(value, n)) entries
  where value is not null
$$;

-- Changes that turn `base` into `target` for one kind of work, optionally
-- limited to a bed or an area. Composters are recorded on their own and are
-- never part of a draft's changes.
create function private.scene_changes(base jsonb, target jsonb, activity_type text, scope_bed text, scope_area text) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  changes jsonb := '[]';
  bed_id text; area_id text;
  old_bed jsonb; new_bed jsonb; old_areas jsonb; new_areas jsonb;
  old_area jsonb; new_area jsonb; old_value jsonb; new_value jsonb; clear_crop boolean;
begin
  if activity_type not in ('layout','planting','mulch','transplant') then return changes; end if;
  if activity_type='layout' and scope_bed is null and base->'dimensions' is distinct from target->'dimensions' then
    changes := changes || private.change('garden',null,null,base->'dimensions',target->'dimensions');
  end if;
  for bed_id in
    select id from (select value->>'id' as id from jsonb_array_elements(base->'beds')
      union select value->>'id' from jsonb_array_elements(target->'beds')) beds
    where scope_bed is null or id=scope_bed order by id
  loop
    old_bed := private.scene_bed(base,bed_id);
    new_bed := private.scene_bed(target,bed_id);
    if activity_type='layout' and scope_area is null and (old_bed-'areaPlan') is distinct from (new_bed-'areaPlan') then
      changes := changes || private.change('bed',bed_id,null,
        case when new_bed is null then old_bed else old_bed-'areaPlan' end,new_bed-'areaPlan');
    end if;
    if new_bed is null then continue; end if;
    old_areas := private.bed_areas(old_bed);
    new_areas := private.bed_areas(new_bed);
    for area_id in
      select id from (select value->>'id' as id from jsonb_array_elements(old_areas)
        union select value->>'id' from jsonb_array_elements(new_areas)) areas
      where scope_area is null or id=scope_area order by id
    loop
      select value into old_area from jsonb_array_elements(old_areas) where value->>'id'=area_id;
      select value into new_area from jsonb_array_elements(new_areas) where value->>'id'=area_id;
      -- A resize that leaves no room for the rows clears them.
      clear_crop := coalesce(old_area->>'kind'='rows' and new_area is not null
        and (old_area->'widthCm',old_area->'lengthCm') is distinct from (new_area->'widthCm',new_area->'lengthCm')
        and private.pattern_row_candidates(old_area || private.bounds(new_area)) <= 0,false);
      if activity_type='layout' then
        old_value := case when new_area is null or clear_crop then old_area else private.bounds(old_area) end;
        new_value := private.bounds(new_area);
        if old_value is distinct from new_value then
          changes := changes || private.change(case when clear_crop then 'prepare-area' else 'area' end,bed_id,area_id,old_value,new_value);
        end if;
      elsif new_area is not null then
        if activity_type='mulch' then
          old_value := coalesce(old_area->'mulch','[]'); new_value := coalesce(new_area->'mulch','[]');
        else
          old_value := case when not clear_crop then private.area_crop(old_area) end; new_value := private.area_crop(new_area);
        end if;
        if old_value is distinct from new_value or activity_type='transplant' then
          changes := changes || private.change(
            case when activity_type='mulch' then 'mulch' else 'crop' end,bed_id,area_id,old_value,new_value,
            jsonb_build_object('area',private.bounds(new_area),'bed',private.bounds(new_bed)));
        end if;
      end if;
    end loop;
  end loop;
  return changes;
end;
$$;

-- The scene after the changes. Raises P4510 when the garden no longer matches
-- what a change expects, P4513 when a transplant is already done and P4511
-- when the result would not be a valid garden.
create function private.apply_changes(scene jsonb, changes jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  change jsonb; facet text; bed_id text; area_id text;
  bed jsonb; areas jsonb; area jsonb;
  old_value jsonb; new_value jsonb; current_value jsonb;
  current_crop jsonb; target_crop jsonb; completed jsonb; occupied jsonb; pending jsonb;
  resolved jsonb := '[]';
begin
  -- Transplant batches are resolved against the scene as it is now: the
  -- positions planted this time become the crop change they amount to.
  for change in select value from jsonb_array_elements(changes) loop
    bed := private.scene_bed(scene,change->>'bed');
    select value into area from jsonb_array_elements(private.bed_areas(bed))
      where value->>'id'=change->>'area';
    current_crop := private.area_crop(area);
    if change->>'facet'='transplant-positions' then
      completed := change->'completedPositions';
      target_crop := change->'after';
      if jsonb_typeof(completed) is distinct from 'array' then
        raise exception 'Choose the positions you actually transplanted' using errcode='P4525';
      end if;
      if private.bounds(area) is distinct from change#>'{bounds,area}'
        or private.bounds(bed) is distinct from change#>'{bounds,bed}' then
        raise exception 'Record the required area layout first' using errcode='P4510';
      end if;
      if private.position_crop(current_crop) is distinct from target_crop
        and current_crop is distinct from nullif(change->'before','null') then
        raise exception 'The affected garden state changed' using errcode='P4510';
      end if;
      occupied := private.occupied_positions(area,target_crop);
      if exists (select 1 from jsonb_array_elements_text(completed) p(id)
        join jsonb_array_elements_text(occupied) o(id) using (id)) then
        raise exception 'Some transplant positions are already planted' using errcode='P4513';
      end if;
      select jsonb_agg(value order by value) into occupied from jsonb_array_elements(occupied || completed);
      -- Once every position is planted the area is an ordinary crop again.
      if jsonb_array_length(occupied)=(select count(*) from private.transplant_positions(target_crop || (change#>'{bounds,area}'))) then
        change := change || jsonb_build_object('facet','crop','before',current_crop,'after',target_crop);
      else
        change := change || jsonb_build_object('facet','crop','before',current_crop,
          'after',target_crop || jsonb_build_object('occupiedPlantPositions',occupied));
      end if;
    elsif area ? 'occupiedPlantPositions' then
      if change->>'facet'='transplant-crop' or (change->>'facet'='crop'
        and private.position_crop(current_crop) = change->'after') then
        raise exception 'Record the remaining transplant positions separately' using errcode='P4510';
      end if;
      if change->>'facet'='area' and nullif(change->'after','null') is not null
        and (area->'widthCm',area->'lengthCm') is distinct from (change#>'{after,widthCm}',change#>'{after,lengthCm}') then
        raise exception 'Prepare the partially planted area before resizing it' using errcode='P4510';
      end if;
    end if;
    resolved := resolved || jsonb_build_array(change);
  end loop;

  for change in select value from jsonb_array_elements(resolved) loop
    facet := change->>'facet'; bed_id := change->>'bed'; area_id := change->>'area';
    bed := private.scene_bed(scene,bed_id);
    areas := private.bed_areas(bed);
    select value into area from jsonb_array_elements(areas) where value->>'id'=area_id;

    -- One crop of a mixed area: the others stay pending until their own transplant.
    if facet='transplant-crop' then
      current_crop := private.area_crop(area);
      target_crop := change->'after';
      pending := current_crop->'pendingTransplantCropKeys';
      if pending is not null and current_crop - 'pendingTransplantCropKeys' = target_crop then
        if not pending ? (change->>'cropKey') then
          raise exception 'This crop has already been transplanted' using errcode='P4513';
        end if;
      elsif current_crop is not distinct from nullif(change->'before','null') then
        pending := change->'cropKeys';
      else
        raise exception 'The affected garden state changed' using errcode='P4510';
      end if;
      pending := pending - (change->>'cropKey');
      if jsonb_array_length(pending)>0 then
        target_crop := target_crop || jsonb_build_object('pendingTransplantCropKeys',pending);
      end if;
      change := change || jsonb_build_object('facet','crop','before',current_crop,'after',target_crop);
      facet := 'crop';
    end if;

    old_value := nullif(change->'before','null'); new_value := nullif(change->'after','null');
    if facet='garden' then
      current_value := scene->'dimensions';
    elsif facet='bed' then
      current_value := case when new_value is null then bed else bed-'areaPlan' end;
    else
      if bed is null then raise exception 'Record the bed preparation first' using errcode='P4510'; end if;
      if facet in ('area','prepare-area') then
        current_value := case when new_value is null or facet='prepare-area' then area else private.bounds(area) end;
      else
        if private.bounds(area) is distinct from change#>'{bounds,area}'
          or private.bounds(bed) is distinct from change#>'{bounds,bed}' then
          raise exception 'Record the required area layout first' using errcode='P4510';
        end if;
        current_value := case when facet='mulch' then area->'mulch' else private.area_crop(area) end;
      end if;
    end if;
    if current_value is distinct from old_value then
      raise exception 'The affected garden state changed' using errcode='P4510';
    end if;

    if facet='garden' then
      scene := jsonb_set(scene,'{dimensions}',new_value);
      continue;
    elsif facet='bed' then
      bed := case when new_value is not null then coalesce(bed,'{}') || new_value end;
    else
      if facet in ('area','prepare-area') then
        if facet='prepare-area' then area := private.clear_crop(area); end if;
        area := case when new_value is not null then coalesce(area,jsonb_build_object(
          'id',area_id,'kind','unplanted','name','','purpose','crop','mulch','[]'::jsonb,'prepared',true)) || new_value end;
      elsif facet='mulch' then
        area := jsonb_set(area,'{mulch}',new_value);
      else
        area := private.clear_crop(area);
        if new_value is not null then area := (area-'prepared') || new_value; end if;
      end if;
      bed := (bed-'areaPlan') || jsonb_build_object('areaPlan',jsonb_build_object(
        'version',6,'respectAreaSpacing',false,'areas',private.replace_by_id(areas,area_id,area)));
    end if;
    scene := jsonb_set(scene,'{beds}',private.replace_by_id(scene->'beds',bed_id,bed));
  end loop;
  if not private.valid_scene(scene) then
    raise exception 'The work would create an invalid garden layout' using errcode='P4511';
  end if;
  return scene;
end;
$$;

-- Whether the changes apply to the scene and leave a valid garden.
create function private.changes_fit(scene jsonb, changes jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  perform private.apply_changes(scene, changes);
  return true;
exception when sqlstate 'P4510' or sqlstate 'P4511' then return false;
end;
$$;

commit;
