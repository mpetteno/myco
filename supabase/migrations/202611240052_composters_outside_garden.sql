begin;

-- A composter can sit beyond the planted field, including above or to its left.
-- The history document validator still checks bed bounds against the garden dimensions.
create or replace function public.myco_valid_composters(w bigint, l bigint, beds jsonb, bins jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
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
$$;

notify pgrst, 'reload schema';
commit;
