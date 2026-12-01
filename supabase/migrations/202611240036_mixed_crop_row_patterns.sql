begin;

-- Pure validation only: no saved gardens, history, catalogue or task rows change.
-- A negative candidate count denotes an invalid pattern. Arithmetic stays numeric
-- so proportional section allocation agrees with the client's BigInt allocation.
create function public.myco_pattern_row_candidates(area jsonb) returns numeric
language plpgsql immutable set search_path='' as $$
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
  if jsonb_typeof(pattern) is distinct from 'object' or coalesce(kind,'') not in ('single','alternating','sections') then return -1; end if;
  if kind='single' then
    if exists(select 1 from jsonb_object_keys(pattern) k where k not in ('kind','plant','plantSpacingCm')) then return -1; end if;
    entries := jsonb_build_array(pattern);
  else
    if exists(select 1 from jsonb_object_keys(pattern) k where k not in ('kind','entries'))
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
    if not public.myco_valid_plant_snapshot(plant) or jsonb_typeof(entry->'plantSpacingCm') is distinct from 'number' then return -1; end if;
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

alter function public.myco_valid_area_plans(jsonb) rename to myco_valid_area_plans_v5;
create function public.myco_valid_area_plans(beds jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare bed jsonb; area jsonb; normalized jsonb; normalized_areas jsonb; pattern jsonb; plant jsonb;
  candidates numeric; amount numeric; minimum numeric; row_areas integer;
begin
  if jsonb_typeof(beds) is distinct from 'array' then return false; end if;
  for bed in select jsonb_array_elements(beds) loop
    if bed->'areaPlan'->'version' is distinct from '6'::jsonb then
      if not public.myco_valid_area_plans_v5(jsonb_build_array(bed)) then return false; end if;
      continue;
    end if;
    if bed->'areaPlan'->'respectAreaSpacing' is distinct from 'false'::jsonb
      or jsonb_typeof(bed->'areaPlan'->'areas') is distinct from 'array' then return false; end if;
    if jsonb_array_length(bed->'areaPlan'->'areas')>12 then return false; end if;
    normalized_areas := '[]'::jsonb; candidates := 0; row_areas := 0;
    for area in select jsonb_array_elements(bed->'areaPlan'->'areas') loop
      if area->>'kind'='rows' then
        amount := public.myco_pattern_row_candidates(area);
        if amount<0 then return false; end if;
        candidates := candidates+amount; row_areas := row_areas+1;
        if candidates>20000 then return false; end if;
        pattern := area->'pattern';
        if pattern->>'kind'='single' then
          normalized := (area-'pattern')||jsonb_build_object('plant',pattern->'plant','plantSpacingCm',pattern->'plantSpacingCm');
        else
          select max(coalesce((e->'plant'->>'borderDistanceCm')::numeric,15)) into minimum from jsonb_array_elements(pattern->'entries') e;
          plant := (pattern->'entries'->0->'plant')||jsonb_build_object('borderDistanceCm',minimum);
          normalized := (area-'pattern')||jsonb_build_object('plant',plant,'plantSpacingCm',greatest((area->>'widthCm')::numeric,(area->>'lengthCm')::numeric),'rowCount',1);
        end if;
        normalized_areas := normalized_areas||jsonb_build_array(normalized);
      else
        if area ? 'pattern' then return false; end if;
        normalized_areas := normalized_areas||jsonb_build_array(area);
      end if;
    end loop;
    if row_areas>0 and candidates=0 then return false; end if;
    normalized := jsonb_set(jsonb_set(bed,'{areaPlan,version}','5'::jsonb),'{areaPlan,areas}',normalized_areas);
    if not public.myco_valid_area_plans_v5(jsonb_build_array(normalized)) then return false; end if;
  end loop;
  return true;
exception when invalid_text_representation or numeric_value_out_of_range then return false;
end; $$;

-- Existing CHECK expressions bind function OIDs, so explicitly rebind the area
-- constraint to the new entry point. No document upgrade or rewrite is performed.
alter table public.gardens drop constraint gardens_valid_areas;
alter table public.gardens add constraint gardens_valid_areas check(public.myco_valid_area_plans(beds));

create function public.myco_protect_pattern_format() returns trigger
language plpgsql set search_path='' as $$
declare previous jsonb; current_bed jsonb;
begin
  for previous in select jsonb_array_elements(old.beds) loop
    if previous->'areaPlan'->'version'='6'::jsonb then
      for current_bed in select jsonb_array_elements(new.beds) loop
        if current_bed->'id'=previous->'id' and current_bed->'areaPlan'->'version' is distinct from '6'::jsonb then
          raise exception 'This planting format requires the pattern editor' using errcode='23514';
        end if;
      end loop;
    end if;
  end loop;
  return new;
end; $$;
create trigger gardens_pattern_format before update of beds on public.gardens
for each row execute function public.myco_protect_pattern_format();
revoke all on function public.myco_protect_pattern_format() from public,anon,authenticated;
revoke all on function public.myco_pattern_row_candidates(jsonb),public.myco_valid_area_plans(jsonb),public.myco_valid_area_plans_v5(jsonb) from public,anon;
grant execute on function public.myco_pattern_row_candidates(jsonb),public.myco_valid_area_plans(jsonb),public.myco_valid_area_plans_v5(jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
