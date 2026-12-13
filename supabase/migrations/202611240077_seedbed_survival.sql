begin;

alter table public.plant_guidance
  add column seedbed_survival_percent integer
    check (seedbed_survival_percent between 1 and 100);

grant insert (seedbed_survival_percent), update (seedbed_survival_percent)
  on public.plant_guidance to authenticated;

-- Older crop editors can still omit the optional field.
create or replace function public.myco_save_crop_editor(
  crop_id uuid, cultivar_id uuid, expected_version bigint, expected_crop_version bigint,
  details jsonb, changes jsonb
) returns void language plpgsql security definer set search_path = '' as $$
declare
  crop public.plant_types; variety public.plant_cultivars;
  item jsonb; payload jsonb; loaded jsonb; source_row jsonb;
  table_name text; allowed text[]; columns_sql text; selected_sql text;
  entry_id uuid; entry_version bigint; owner_id uuid;
  owner_kind text; own boolean;
begin
  if not exists(select 1 from public.catalogue_administrators where user_id=(select auth.uid())) then
    raise exception 'Only catalogue administrators can save' using errcode='42501';
  end if;
  if crop_id is null or expected_version is null or expected_crop_version is null
     or jsonb_typeof(details) is distinct from 'object' or jsonb_typeof(changes) is distinct from 'array'
     or jsonb_array_length(changes)>1000 then
    raise exception 'Invalid crop draft' using errcode='22023';
  end if;
  select * into crop from public.plant_types where id=crop_id for update;
  if not found or crop.version<>expected_crop_version then
    raise exception 'Crop changed; refresh before saving' using errcode='40001';
  end if;
  if cultivar_id is not null then
    select * into variety from public.plant_cultivars where id=cultivar_id and plant_type_id=crop_id for update;
    if not found or variety.version<>expected_version then
      raise exception 'Cultivar changed; refresh before saving' using errcode='40001';
    end if;
    table_name := 'plant_cultivars'; owner_kind := 'cultivar'; owner_id := cultivar_id;
    allowed := array['name','notes','plant_spacing_cm','row_spacing_cm','border_distance_cm','living_mulch_enabled'];
  else
    if crop.version<>expected_version then raise exception 'Crop changed' using errcode='40001'; end if;
    table_name := 'plant_types'; owner_kind := 'plant'; owner_id := crop_id;
    allowed := array['name','notes','family_id','scientific_name','plant_spacing_cm','row_spacing_cm','border_distance_cm','living_mulch_enabled'];
  end if;
  -- Older clients omit the field. An explicit cultivar null restores inheritance.
  if details ? 'moon_preference' then
    allowed := array_append(allowed, 'moon_preference');
  end if;
  if exists(select 1 from jsonb_object_keys(details) k where not k=any(allowed))
     or not (details ?& allowed) then
    raise exception 'Invalid detail fields' using errcode='22023';
  end if;
  select string_agg(format('%I', key),','), string_agg(format('v.%I',key),',')
    into columns_sql,selected_sql from unnest(allowed) key;
  execute format('update public.%I set (%s)=(select %s from jsonb_populate_record(null::public.%I,$1) v) where id=$2',table_name,columns_sql,selected_sql,table_name)
    using details,owner_id;

  if exists(select 1 from jsonb_array_elements(changes) c where c->>'id' is not null group by c->>'table',c->>'id' having count(*)>1) then
    raise exception 'Duplicate draft entries' using errcode='22023';
  end if;
  for item in select jsonb_array_elements(changes) loop
    table_name := item->>'table'; payload := item->'details';
    entry_id := (item->>'id')::uuid; entry_version := (item->>'version')::bigint;
    case table_name
      when 'plant_guidance' then allowed := array['plant_type_id','cultivar_id','sun_requirement','tolerates_shade','rotation_years','organic_feed_level','feed_in_planting_hole','monthly_feed','reduce_water_before_harvest','stop_water_before_harvest','watering_notes'];
      when 'plant_depths' then allowed := array['plant_type_id','cultivar_id','planting_method','depth_cm','notes'];
      when 'companion_rules' then allowed := array['family_a_id','plant_a_id','cultivar_a_id','family_b_id','plant_b_id','cultivar_b_id','relationship','notes'];
      when 'rotation_rules' then allowed := array['current_family_id','current_plant_id','current_cultivar_id','previous_family_id','previous_plant_id','previous_cultivar_id','relationship','notes'];
      when 'plant_calendar_entries' then allowed := array['plant_type_id','cultivar_id','calendar_profile_id','activity','planting_method','notes'];
      else raise exception 'Invalid crop editor table' using errcode='22023';
    end case;
    -- Older clients omit the range. Explicit nulls clear it or restore cultivar inheritance.
    if table_name = 'plant_guidance'
       and payload ?| array['seedbed_transplant_min_days','seedbed_transplant_max_days'] then
      allowed := allowed || array['seedbed_transplant_min_days','seedbed_transplant_max_days'];
    end if;
    if table_name='plant_guidance' then
      if payload ? 'preparation_category_id' then allowed := array_append(allowed,'preparation_category_id'); end if;
      if payload ? 'irrigation_l_m2_per_watering' then allowed := array_append(allowed,'irrigation_l_m2_per_watering'); end if;
    end if;
    if table_name = 'plant_guidance' and payload ? 'seedbed_survival_percent' then
      allowed := array_append(allowed, 'seedbed_survival_percent');
    end if;
    if jsonb_typeof(payload) is distinct from 'object'
       or exists(select 1 from jsonb_object_keys(payload) k where not k=any(allowed))
       or not (payload ?& allowed) then
      raise exception 'Invalid guidance fields' using errcode='22023';
    end if;
    if table_name in ('plant_guidance','plant_depths','plant_calendar_entries') then
      own := (payload->>'plant_type_id')::uuid=crop_id and (payload->>'cultivar_id')::uuid is not distinct from cultivar_id;
    elsif table_name='rotation_rules' then
      own := payload->>(case when cultivar_id is null then 'current_plant_id' else 'current_cultivar_id' end)=owner_id::text;
    else
      own := payload->>(owner_kind || '_a_id')=owner_id::text or payload->>(owner_kind || '_b_id')=owner_id::text;
    end if;
    if own is distinct from true then raise exception 'Guidance belongs to a different entry' using errcode='23514'; end if;
    if item->>'source_id' is not null then
      execute format('select to_jsonb(t) from public.%I t where id=$1 for share',table_name) into source_row using (item->>'source_id')::uuid;
      if source_row is null or (source_row->>'version')::bigint is distinct from (item->>'source_version')::bigint then
        raise exception 'Inherited guidance changed' using errcode='40001';
      end if;
    end if;
    if entry_id is not null then
      execute format('select to_jsonb(t) from public.%I t where id=$1 for update',table_name) into loaded using entry_id;
      if loaded is null or (loaded->>'version')::bigint is distinct from entry_version then
        raise exception 'Guidance changed' using errcode='40001';
      end if;
      if table_name in ('plant_guidance','plant_depths','plant_calendar_entries') then
        own := (loaded->>'plant_type_id')::uuid=crop_id and (loaded->>'cultivar_id')::uuid is not distinct from cultivar_id;
      elsif table_name='rotation_rules' then
        own := loaded->>(case when cultivar_id is null then 'current_plant_id' else 'current_cultivar_id' end)=owner_id::text;
      else
        own := loaded->>(owner_kind || '_a_id')=owner_id::text or loaded->>(owner_kind || '_b_id')=owner_id::text;
      end if;
      if own is distinct from true then raise exception 'Cannot edit inherited guidance' using errcode='23514'; end if;
    end if;
    if coalesce((item->>'remove')::boolean,false) then
      if entry_id is null then raise exception 'Missing guidance entry' using errcode='22023'; end if;
      if table_name='plant_calendar_entries' then
        delete from public.calendar_windows where calendar_entry_id=entry_id;
        update public.calendar_profiles set notes=notes where id=(loaded->>'calendar_profile_id')::uuid;
      end if;
      execute format('delete from public.%I where id=$1',table_name) using entry_id;
    elsif table_name='plant_calendar_entries' then
      perform public.myco_save_calendar_entry(entry_id,entry_version,payload,item->'windows');
    else
      select string_agg(format('%I', key),','),string_agg(format('v.%I',key),',') into columns_sql,selected_sql from unnest(allowed) key;
      if entry_id is null then
        execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I,$1) v',table_name,columns_sql,selected_sql,table_name) using payload;
      else
        execute format('update public.%I set (%s)=(select %s from jsonb_populate_record(null::public.%I,$1) v) where id=$2',table_name,columns_sql,selected_sql,table_name) using payload,entry_id;
      end if;
    end if;
  end loop;
end;
$$;

create or replace function public.myco_valid_draft_seedbed(seedbed jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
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

create or replace function public.myco_valid_seedbed_task_plan(entries jsonb, draft jsonb, activity text, scope_bed text)
returns boolean language plpgsql immutable set search_path='' as $$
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
    if not public.myco_valid_draft_seedbed(jsonb_build_object('links','[]'::jsonb,
      'manual',jsonb_build_array(jsonb_build_object('plant',plant,'seeds',1))))
      or jsonb_typeof(line->'planned') is distinct from 'number'
      or jsonb_typeof(line->'buffer') is distinct from 'number'
      or jsonb_typeof(line->'sources') is distinct from 'array' then return false; end if;
    crop := public.myco_seedbed_crop_key(plant);
    buffer := (line->>'buffer')::numeric;
    if activity = 'seedbed_sowing' then
      if seen_lines @> jsonb_build_array(crop) then return false; end if;
      seen_lines := seen_lines || jsonb_build_array(crop);
      if buffer <> coalesce((
        select (entry->>'seeds')::numeric from jsonb_array_elements(draft#>'{seedbed,manual}') entry
        where public.myco_seedbed_crop_key(entry->'plant') = crop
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
        cross join lateral jsonb_array_elements(coalesce(bed#>'{areaPlan,areas}',bed#>'{plantingPlan,areas}')) area
        cross join lateral jsonb_array_elements(case
          when area#>>'{pattern,kind}' = 'single' then jsonb_build_array(area->'pattern')
          when area ? 'pattern' then area#>'{pattern,entries}'
          else jsonb_build_array(area)
        end) entry
        where bed->>'id'=source->>'bedId' and area->>'id'=source->>'areaId'
          and (not (bed ? 'areaPlan') or area->>'kind'='rows')
          and public.myco_seedbed_crop_key(entry->'plant')=crop
      ) then return false; end if;
      source_count := (source->>'count')::numeric;
      if source_count <> trunc(source_count) or source_count not between 1 and (case when activity = 'seedbed_sowing' then 2000000 else 20000 end) then return false; end if;
      linked := linked + source_count;
      seen_sources := seen_sources || jsonb_build_array(identity);
    end loop;
    if linked + buffer not between 1 and 2147483647 or (line->>'planned')::numeric <> linked + buffer then return false; end if;
  end loop;
  return true;
end;
$$;

notify pgrst,'reload schema';
commit;
