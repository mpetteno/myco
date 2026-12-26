-- Layout changes: reading a scene, and the changes between two scenes.
-- Nothing here touches a table. The layout_document migration describes a
-- scene and checks it.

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
  select crop - 'occupiedPlantPositions'
$$;

-- Every plant position of a rows area with the crop that belongs there.
create function private.transplant_positions(area jsonb) returns table(position_id text, crop_key text)
language plpgsql immutable set search_path = '' as $$
declare
  pattern jsonb := area->'pattern'; kind text := pattern->>'kind';
  components jsonb := private.pattern_components(area); n integer := jsonb_array_length(components);
  counts integer[]; rows integer; row_no integer; column_no integer; component integer;
begin
  if coalesce(private.pattern_row_candidates(area),0) not between 1 and private.max_plants_per_bed() then
    return;
  end if;
  select layout.row_count, layout.counts into rows, counts from private.pattern_layout(area) layout;
  for row_no in 0..rows-1 loop
    if kind='in-row' then
      for column_no in 0..counts[1]-1 loop
        component := case when pattern->>'sequence'='shifted' then (column_no+row_no)%n
          when pattern->>'sequence'='mirrored' and row_no%2=1 then n-1-column_no%n else column_no%n end;
        position_id := concat(row_no,':',component,':',column_no);
        crop_key := private.seedbed_crop_key(components->component->'crop');
        return next;
      end loop;
    else
      for i in 1..n loop
        if kind='alternating' and row_no%n<>i-1 then continue; end if;
        crop_key := private.seedbed_crop_key((components->(i-1))->'crop');
        for column_no in 0..counts[i]-1 loop
          position_id := concat(row_no,':',i-1,':',column_no);
          return next;
        end loop;
      end loop;
    end if;
  end loop;
end; $$;

-- Positions of an area that hold a plant of the given crop. An area without
-- `occupiedPlantPositions` is fully planted.
create function private.occupied_positions(area jsonb, target_crop jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when private.position_crop(private.area_crop(area)) is distinct from target_crop then '[]'::jsonb
    when area ? 'occupiedPlantPositions' then area->'occupiedPlantPositions'
    else coalesce((select jsonb_agg(p.position_id order by p.position_id)
      from private.transplant_positions(area) p), '[]'::jsonb) end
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

-- ---------------------------------------------------------------------------
-- Changes: the difference between two scenes, and applying it
-- ---------------------------------------------------------------------------
--
-- A change is { facet, bed, area, before, after, bounds, composter? }. `before` is what the
-- change expects to find, so a change no longer applies once the garden has
-- moved on. Facets:
--   garden                 the garden's dimensions
--   bed                    a bed without its plan; null `after` removes the bed
--   composter              a composter, whose id the change names; null `after` removes it
--   area                   an area's position and size; null `after` removes it
--   prepare-area           a resize that clears the area's crop
--   crop                   what grows in an area
--   mulch                  an area's mulch layers
--   transplant-positions   some positions of a crop, planted as a dated batch
--   green-manure-cut       placeholder; resolved when the cut is recorded

create function private.single_change(facet text, bed_id text, area_id text, old_value jsonb, new_value jsonb, bounds jsonb default null) returns jsonb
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

-- The composters added, changed, moved or removed between two scenes, by id.
create function private.composter_changes(base jsonb, target jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(private.single_change('composter', null, null, before, after)->0
      || jsonb_build_object('composter', id) order by id), '[]')
  from (select coalesce(b.value->>'id', a.value->>'id') as id, b.value as before, a.value as after
    from jsonb_array_elements(coalesce(base->'composters', '[]')) b
    full join jsonb_array_elements(coalesce(target->'composters', '[]')) a on a.value->>'id' = b.value->>'id'
    where a.value is distinct from b.value) differing
$$;

-- Changes that turn `base` into `target` for one kind of work, optionally
-- limited to a bed, an area or a composter. Layout work on the whole garden
-- takes the composters with it.
create function private.scene_changes(
  base jsonb, target jsonb, activity_type text, scope_bed text, scope_area text, scope_composter text default null
) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  changes jsonb := '[]';
  bed_id text; area_id text;
  old_bed jsonb; new_bed jsonb; old_areas jsonb; new_areas jsonb;
  old_area jsonb; new_area jsonb; old_value jsonb; new_value jsonb; clear_crop boolean;
begin
  if activity_type='composter' then
    return (select coalesce(jsonb_agg(value),'[]') from jsonb_array_elements(private.composter_changes(base,target))
      where scope_composter is null or value->>'composter'=scope_composter);
  end if;
  if activity_type not in ('layout','planting','mulch','transplant') then return changes; end if;
  if activity_type='layout' and scope_bed is null and base->'dimensions' is distinct from target->'dimensions' then
    changes := changes || private.single_change('garden',null,null,base->'dimensions',target->'dimensions');
  end if;
  for bed_id in
    select id from (select value->>'id' as id from jsonb_array_elements(base->'beds')
      union select value->>'id' from jsonb_array_elements(target->'beds')) beds
    where scope_bed is null or id=scope_bed order by id
  loop
    old_bed := private.scene_bed(base,bed_id);
    new_bed := private.scene_bed(target,bed_id);
    if activity_type='layout' and scope_area is null and (old_bed-'areaPlan') is distinct from (new_bed-'areaPlan') then
      changes := changes || private.single_change('bed',bed_id,null,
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
          changes := changes || private.single_change(case when clear_crop then 'prepare-area' else 'area' end,bed_id,area_id,old_value,new_value);
        end if;
      elsif new_area is not null then
        if activity_type='mulch' then
          old_value := coalesce(old_area->'mulch','[]'); new_value := coalesce(new_area->'mulch','[]');
        else
          old_value := case when not clear_crop then private.area_crop(old_area) end; new_value := private.area_crop(new_area);
        end if;
        if old_value is distinct from new_value or activity_type='transplant' then
          changes := changes || private.single_change(
            case when activity_type='mulch' then 'mulch' else 'crop' end,bed_id,area_id,old_value,new_value,
            jsonb_build_object('area',private.bounds(new_area),'bed',private.bounds(new_bed)));
        end if;
      end if;
    end loop;
  end loop;
  if activity_type='layout' and scope_bed is null then
    changes := changes || private.composter_changes(base,target);
  end if;
  return changes;
end;
$$;

-- The scene after the changes. Raises P4510 when the garden no longer matches
-- what a change expects, P4513 when a transplant is already done and P4511
-- when the result would not be a valid garden, with the composter in the way as its detail.
create function private.apply_changes(scene jsonb, changes jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  change jsonb; facet text; bed_id text; area_id text;
  bed jsonb; areas jsonb; area jsonb;
  old_value jsonb; new_value jsonb; current_value jsonb;
  current_crop jsonb; target_crop jsonb; completed jsonb; occupied jsonb;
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
      if change->>'facet'='crop' and private.position_crop(current_crop) = change->'after' then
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

    old_value := nullif(change->'before','null'); new_value := nullif(change->'after','null');
    if facet='garden' then
      current_value := scene->'dimensions';
    elsif facet='composter' then
      select value into current_value from jsonb_array_elements(coalesce(scene->'composters','[]'))
        where value->>'id'=change->>'composter';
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
    elsif facet='composter' then
      scene := jsonb_set(scene,'{composters}',
        private.replace_by_id(coalesce(scene->'composters','[]'),change->>'composter',new_value));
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
    raise exception 'The work would create an invalid garden layout'
      using errcode='P4511', detail=private.composter_in_the_way(scene);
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
