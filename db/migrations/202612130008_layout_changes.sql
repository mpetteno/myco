-- Layout changes: reading a scene, the changes between two scenes, and the
-- labels written in them: the names of beds and the numbers of areas.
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

-- Whether plants stand in an area: not in rows whose plants were all harvested or lost.
create function private.area_planted(area jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select private.area_crop(area) is not null and area->'occupiedPlantPositions' is distinct from '[]'::jsonb
$$;

-- Whether an area holds plants or mulch. One that does cannot simply be taken away:
-- what it holds is cleared first, as work of its own.
create function private.area_in_use(area jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select private.area_planted(area) or coalesce(area->'mulch', '[]') <> '[]'
$$;

create function private.clear_crop(area jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select (area - array(select jsonb_object_keys(private.area_crop(area))))
    || jsonb_build_object('kind', 'unplanted', 'purpose', 'crop', 'prepared', true)
$$;

-- A crop without what became of its plants, for comparing with a planned crop: which
-- positions are planted, which plants died or came to the end of their cycle and still
-- stand, and which a draft takes out.
create function private.position_crop(crop jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select crop - array['occupiedPlantPositions', 'spentPlantPositions', 'removedPlantPositions']
$$;

-- Every plant position of a rows area with the crop that belongs there.
create function private.transplant_positions(area jsonb) returns table(position_id text, crop_key text)
language plpgsql immutable set search_path = '' as $$
declare
  pattern jsonb := area->'pattern'; kind text := pattern->>'kind';
  components jsonb := private.pattern_components(area); n integer := jsonb_array_length(components);
  layout record; row_no integer; column_no integer; component integer;
begin
  if coalesce(private.pattern_row_candidates(area),0) not between 1 and private.max_plants_per_bed() then
    return;
  end if;
  select * into layout from private.pattern_layout(area);
  for row_no in 0..layout.row_count-1 loop
    for column_no in 0..private.row_plants(row_no, layout.row_count, layout.counts, layout.plants)-1 loop
      component := case when kind<>'in-row' then row_no%n
        when pattern->>'sequence'='shifted' then (column_no+row_no)%n
        when pattern->>'sequence'='mirrored' and row_no%2=1 then n-1-column_no%n else column_no%n end;
      position_id := concat(row_no,':',component,':',column_no);
      crop_key := private.seedbed_crop_key(components->component->'crop');
      return next;
    end loop;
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

-- The marks of the plants of an area that died or came to the end of their cycle and still
-- stand, as the field to add to a crop; nothing for an area with none.
create function private.spent_plants(area jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when area ? 'spentPlantPositions'
    then jsonb_build_object('spentPlantPositions', area->'spentPlantPositions') else '{}'::jsonb end
$$;

-- A rows area without the plants that stand at the given positions, and without their marks.
-- The area as it is when none of them stands, or with no positions.
create function private.without_plants(area jsonb, positions jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  occupied jsonb; kept jsonb; marks jsonb;
begin
  if area->>'kind' is distinct from 'rows' or jsonb_typeof(positions) is distinct from 'array' then return area; end if;
  occupied := private.occupied_positions(area, private.position_crop(private.area_crop(area)));
  select coalesce(jsonb_agg(value order by value), '[]') into kept
    from jsonb_array_elements(occupied) where not positions @> value;
  if jsonb_array_length(kept) = jsonb_array_length(occupied) then return area; end if;
  marks := coalesce(area->'spentPlantPositions', '{}') - array(select jsonb_array_elements_text(positions));
  return (area - 'spentPlantPositions') || jsonb_build_object('occupiedPlantPositions', kept)
    || case when marks <> '{}' then jsonb_build_object('spentPlantPositions', marks) else '{}'::jsonb end;
end;
$$;

-- A crop with the positions that hold a plant in one order, so that two lists of the same
-- plants are the same list: the app writes the places a draft plants again in its own order.
create function private.plants_in_order(crop jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(crop->'occupiedPlantPositions') = 'array' then jsonb_set(crop, '{occupiedPlantPositions}', (
    select coalesce(jsonb_agg(value order by value), '[]') from jsonb_array_elements(crop->'occupiedPlantPositions')))
    else crop end
$$;

-- What a draft plans to grow in an area: without the plants it takes out, and without marks
-- of spent plants, which only the recorded garden has. Of a rows area with empty places, the
-- positions listed are the ones it plans a plant at.
create function private.planned_crop(area jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select private.plants_in_order(private.area_crop(private.without_plants(area, area->'removedPlantPositions'))
    - array['spentPlantPositions', 'removedPlantPositions'])
$$;

-- An area of a draft as a record holds it: without the plants the draft takes out, and with
-- the marks its spent plants have in `was`, the same area of the garden recorded until then,
-- when it keeps its crop, its rows and its size.
create function private.settled_area(area jsonb, was jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  result jsonb := private.without_plants(area, area->'removedPlantPositions')
    - array['removedPlantPositions', 'spentPlantPositions'];
  marks jsonb;
begin
  if result->>'kind' = 'rows' and was ? 'spentPlantPositions'
    and private.position_crop(private.area_crop(was)) = private.position_crop(private.area_crop(result))
    and (was->'widthCm', was->'lengthCm') is not distinct from (result->'widthCm', result->'lengthCm') then
    select jsonb_object_agg(key, value) into marks from jsonb_each(was->'spentPlantPositions')
      where coalesce(result->'occupiedPlantPositions' ? key, true);
    if marks is not null then result := result || jsonb_build_object('spentPlantPositions', marks); end if;
  end if;
  return result;
end;
$$;

-- The positions a completed change planted: those of the transplant that was done, or of the crop sown.
create function private.planted_positions(change jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select change->case change->>'facet' when 'crop-sowing' then 'positions' else 'completedPositions' end
$$;

-- Whether two plantings of one area get in each other's way: of the same layout, those that
-- plant other positions do not.
create function private.plantings_overlap(a jsonb, b jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select a->>'facet' = 'crop' or b->>'facet' = 'crop' or a->'after' is distinct from b->'after'
    or a->'bounds' is distinct from b->'bounds' or exists (
      select 1 from jsonb_array_elements_text(coalesce(a#>'{transplantBatch,positions}', a->'positions')) p(id)
        join jsonb_array_elements_text(coalesce(b#>'{transplantBatch,positions}', b->'positions')) q(id) using (id))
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
-- moved on. A `crop` or `mulch` change with `leaves` clears an area the draft no
-- longer has: the area goes with the last of what it held. Facets:
--   garden                 the garden's dimensions
--   bed                    a bed without its plan; null `after` removes the bed
--   composter              a composter, whose id the change names; null `after` removes it
--   area                   an area's position and size; null `after` removes it
--   prepare-area           a resize that clears the area's crop
--   crop                   what grows in an area
--   mulch                  an area's mulch layers
--   transplant-positions   some positions of a crop, planted as a dated batch
--   crop-sowing            the positions of one crop of an area with several, sown in place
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

-- A scene with the areas of each bed in the order of the drawing, as an area is
-- known by its number, its place in the list: from the left of a bed as wide as
-- it is long or wider, and from the top of a longer one. Areas that start at the
-- same place along that side go by the other. Every scene is stored like this.
-- `src/domain/layout/areaOrder.ts` keeps the same order.
create function private.areas_in_place(scene jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_set(scene, '{beds}', coalesce((
    select jsonb_agg(case when jsonb_array_length(private.bed_areas(bed)) < 2 then bed else
      jsonb_set(bed, '{areaPlan,areas}', (
        select jsonb_agg(area order by
          case when wide then (area->>'xCm')::numeric else (area->>'yCm')::numeric end,
          case when wide then (area->>'yCm')::numeric else (area->>'xCm')::numeric end, place)
        from jsonb_array_elements(private.bed_areas(bed)) with ordinality a(area, place))) end order by n)
    from jsonb_array_elements(scene->'beds') with ordinality b(bed, n)
      cross join lateral (select (bed->>'widthCm')::numeric >= (bed->>'lengthCm')::numeric as wide) shape), '[]'))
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
  removal jsonb; compared jsonb; bounds jsonb;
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
        -- An area that goes while it holds plants or mulch is cleared, below, and leaves by that.
        if old_value is distinct from new_value and not (new_area is null and private.area_in_use(old_area)) then
          changes := changes || private.single_change(case when clear_crop then 'prepare-area' else 'area' end,bed_id,area_id,old_value,new_value);
        end if;
      elsif new_area is not null then
        bounds := jsonb_build_object('area',private.bounds(new_area),'bed',private.bounds(new_bed));
        if activity_type='mulch' then
          old_value := coalesce(old_area->'mulch','[]'); new_value := coalesce(new_area->'mulch','[]');
          compared := old_value;
        else
          -- The plants a draft takes out of an area that keeps its crop and its rows are
          -- removed as work of its own, apart from anything else it plants there.
          removal := null;
          if activity_type='planting' and not clear_crop and new_area ? 'removedPlantPositions'
            and private.position_crop(private.area_crop(old_area)) = private.position_crop(private.area_crop(new_area))
            and (old_area->'widthCm',old_area->'lengthCm') is not distinct from (new_area->'widthCm',new_area->'lengthCm') then
            select jsonb_agg(value order by value) into removal
              from jsonb_array_elements(private.occupied_positions(old_area,private.position_crop(private.area_crop(old_area))))
              where new_area->'removedPlantPositions' @> value;
          end if;
          if removal is not null then
            changes := changes || jsonb_build_array(private.single_change('plant-removal',bed_id,area_id,
              private.area_crop(old_area),private.position_crop(private.area_crop(old_area)),bounds)->0
              || jsonb_build_object('positions',removal));
          end if;
          old_value := case when not clear_crop then private.area_crop(old_area) end; new_value := private.planned_crop(new_area);
          -- Marks of spent plants are of the recorded garden alone, and never a difference.
          compared := case when not clear_crop then private.plants_in_order(
            private.area_crop(private.without_plants(old_area,removal)) - 'spentPlantPositions') end;
        end if;
        if compared is distinct from new_value or activity_type='transplant' then
          changes := changes || private.single_change(
            case when activity_type='mulch' then 'mulch' else 'crop' end,bed_id,area_id,old_value,new_value,bounds);
        end if;
      elsif activity_type in ('planting','mulch') then
        old_value := case when activity_type='mulch' then nullif(coalesce(old_area->'mulch','[]'),'[]')
          when private.area_planted(old_area) then private.area_crop(old_area) end;
        if old_value is not null then
          changes := changes || jsonb_build_array(private.single_change(
            case when activity_type='mulch' then 'mulch' else 'crop' end,bed_id,area_id,old_value,
            case when activity_type='mulch' then '[]'::jsonb end,
            jsonb_build_object('area',private.bounds(old_area),'bed',private.bounds(new_bed)))->0 || '{"leaves":true}');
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

-- The scene without the areas that the target no longer has and that hold plants or
-- mulch: the garden once they are cleared, which is what layout work is fitted to.
create function private.without_leaving_areas(scene jsonb, target jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_set(scene, '{beds}', coalesce((
    select jsonb_agg(case when planned is null or not bed ? 'areaPlan' then bed else jsonb_set(bed, '{areaPlan,areas}', coalesce((
        select jsonb_agg(area order by place) from jsonb_array_elements(private.bed_areas(bed)) with ordinality a(area, place)
        where not private.area_in_use(area) or exists (
          select 1 from jsonb_array_elements(private.bed_areas(planned)) kept where kept->>'id' = area->>'id')), '[]')) end
      order by n)
    from jsonb_array_elements(scene->'beds') with ordinality b(bed, n)
      cross join lateral (select private.scene_bed(target, bed->>'id') as planned) plan), '[]'))
$$;

-- The first items of a list; all of them when it is shorter.
create function private.first_items(items jsonb, size integer) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(value order by n), '[]') from jsonb_array_elements(items) with ordinality a(value, n) where n <= size
$$;

-- The part of a mulch change that lays one layer, counted from the ground, on those under it. The
-- lowest layer still to lay takes the place of what the area has. `layer` says which one it is, of how
-- many. Raises 22023 when that layer is already there, or the area has it alone.
create function private.mulch_layer_change(change jsonb, layer integer) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  layers jsonb := change->'after'; total integer := jsonb_array_length(change->'after'); laid integer;
begin
  select coalesce(min(n) - 1, total) into laid from jsonb_array_elements(layers) with ordinality a(value, n)
    where value is distinct from change->'before'->(n::integer - 1);
  if layer is null or total < 2 or layer not between laid + 1 and total then
    raise exception 'Choose a mulch layer still to lay' using errcode = '22023';
  end if;
  return change || jsonb_build_object('after', private.first_items(layers, layer),
    'before', case when layer = laid + 1 then change->'before' else private.first_items(layers, layer - 1) end,
    'layer', jsonb_build_object('number', layer, 'of', total));
end;
$$;

-- Whether two changes lay different layers of the same mulch, one over the other.
create function private.layers_apart(a jsonb, b jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(case when (a#>>'{layer,number}')::integer < (b#>>'{layer,number}')::integer
      then private.first_items(b->'before', (a#>>'{layer,number}')::integer) = a->'after'
    when (a#>>'{layer,number}')::integer > (b#>>'{layer,number}')::integer
      then private.first_items(a->'before', (b#>>'{layer,number}')::integer) = b->'after' end, false)
$$;

-- The scene after the changes, which may not be a valid garden. Raises P4510 when
-- the garden no longer matches what a change expects, P4513 when a transplant is
-- already done, P4528 when a mulch layer goes on others not laid yet and P4530 when none
-- of the plants to take out stands any more. `as_they_say` takes the changes to the letter:
-- taking work back must find the garden as that work left it.
create function private.changed_scene(scene jsonb, changes jsonb, as_they_say boolean default false) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  change jsonb; facet text; bed_id text; area_id text;
  bed jsonb; areas jsonb; area jsonb;
  old_value jsonb; new_value jsonb; current_value jsonb;
  current_crop jsonb; target_crop jsonb; completed jsonb; occupied jsonb;
  resolved jsonb := '[]';
begin
  -- Transplant batches and the sowing of one crop are resolved against the scene as it is
  -- now: the positions planted this time become the crop change they amount to.
  for change in select value from jsonb_array_elements(changes) loop
    bed := private.scene_bed(scene,change->>'bed');
    select value into area from jsonb_array_elements(private.bed_areas(bed))
      where value->>'id'=change->>'area';
    current_crop := private.area_crop(area);
    if change->>'facet' in ('transplant-positions','crop-sowing') then
      completed := private.planted_positions(change);
      target_crop := change->'after';
      if jsonb_typeof(completed) is distinct from 'array' then
        raise exception 'Choose the positions you actually transplanted' using errcode='P4525';
      end if;
      if private.bounds(area) is distinct from change#>'{bounds,area}'
        or private.bounds(bed) is distinct from change#>'{bounds,bed}' then
        raise exception 'Record the required area layout first' using errcode='P4510';
      end if;
      -- Bare ground where a part of the same crop stood takes the rest of it too: the
      -- transplant that planted that part was undone, or is recorded later.
      if private.position_crop(current_crop) is distinct from target_crop
        and current_crop is distinct from nullif(change->'before','null')
        and (current_crop is not null or private.position_crop(change->'before') is distinct from target_crop) then
        raise exception 'The affected garden state changed' using errcode='P4510';
      end if;
      occupied := private.occupied_positions(area,target_crop);
      if exists (select 1 from jsonb_array_elements_text(completed) p(id)
        join jsonb_array_elements_text(occupied) o(id) using (id)) then
        raise exception 'Some transplant positions are already planted' using errcode='P4513';
      end if;
      select jsonb_agg(value order by value) into occupied from jsonb_array_elements(occupied || completed);
      -- Once every position is planted the area is an ordinary crop again. Plants that
      -- stand there spent keep their marks.
      if jsonb_array_length(occupied)=(select count(*) from private.transplant_positions(target_crop || (change#>'{bounds,area}'))) then
        change := change || jsonb_build_object('facet','crop','before',current_crop,'after',target_crop || private.spent_plants(area));
      else
        change := change || jsonb_build_object('facet','crop','before',current_crop,
          'after',target_crop || jsonb_build_object('occupiedPlantPositions',occupied) || private.spent_plants(area));
      end if;
    elsif change->>'facet'='plant-removal' then
      -- The plants taken out are those of the planned ones that stand in the scene as it is now.
      if area is null or private.position_crop(current_crop) is distinct from change->'after' then
        raise exception 'The affected garden state changed' using errcode='P4510';
      end if;
      -- They stand at their places wherever the area is by then, as long as it has the size it had.
      if (area->'widthCm',area->'lengthCm') is distinct from (change#>'{bounds,area,widthCm}',change#>'{bounds,area,lengthCm}') then
        raise exception 'Record the required area layout first' using errcode='P4510';
      end if;
      area := private.without_plants(area,change->'positions');
      if private.area_crop(area) = current_crop then
        -- Of several areas cleared together, one whose plants are all gone by then is left as it is.
        if jsonb_array_length(changes)>1 then continue; end if;
        raise exception 'None of these plants stands any more' using errcode='P4530';
      end if;
      change := (change - 'positions') || jsonb_build_object('facet','crop','before',current_crop,'after',private.area_crop(area),
        'bounds',jsonb_build_object('area',private.bounds(area),'bed',private.bounds(bed)));
    elsif not as_they_say and change->>'facet'='crop' and nullif(change->'after','null') is null and current_crop is not null
      and private.position_crop(current_crop) = private.position_crop(nullif(change->'before','null')) then
      -- Clearing an area takes out the plants that stand in it by then, whichever were
      -- harvested or marked since it was planned.
      change := change || jsonb_build_object('before',current_crop);
    elsif area ? 'occupiedPlantPositions' or area ? 'spentPlantPositions' then
      if area ? 'occupiedPlantPositions' and change->>'facet'='crop' and private.position_crop(current_crop) = change->'after' then
        raise exception 'Record the remaining transplant positions separately' using errcode='P4510';
      end if;
      if change->>'facet'='area' and nullif(change->'after','null') is not null
        and (area->'widthCm',area->'lengthCm') is distinct from (change#>'{after,widthCm}',change#>'{after,lengthCm}') then
        raise exception 'Prepare the partially planted area before resizing it' using errcode='P4510';
      end if;
    end if;
    resolved := resolved || jsonb_build_array(change);
  end loop;
  if resolved='[]' and changes<>'[]' then
    raise exception 'None of these plants stands any more' using errcode='P4530';
  end if;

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
        -- What leaves with its area is cleared wherever the area and its bed are by then, and so are
        -- the plants an area that stays is emptied of.
        if not change ? 'leaves' and not (facet='crop' and new_value is null) and (private.bounds(area) is distinct from change#>'{bounds,area}'
          or private.bounds(bed) is distinct from change#>'{bounds,bed}') then
          raise exception 'Record the required area layout first' using errcode='P4510';
        end if;
        current_value := case when facet='mulch' then area->'mulch' else private.area_crop(area) end;
      end if;
    end if;
    if current_value is distinct from old_value then
      if facet='mulch' and change ? 'layer'
        and private.first_items(old_value,jsonb_array_length(current_value)) = current_value then
        raise exception 'Lay the layers under this one first' using errcode='P4528';
      end if;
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
        -- A whole area comes back as it was; a place alone is that of bare ground, or the new one of the area.
        area := case when new_value ? 'kind' then new_value when new_value is not null then coalesce(area,jsonb_build_object(
          'id',area_id,'kind','unplanted','name','','purpose','crop','mulch','[]'::jsonb,'prepared',true)) || new_value end;
      elsif facet='mulch' then
        area := jsonb_set(area,'{mulch}',new_value);
      else
        area := private.clear_crop(area);
        if new_value is not null then area := (area-'prepared') || new_value; end if;
      end if;
      -- An area the draft no longer has goes once it holds nothing.
      if change ? 'leaves' and not private.area_in_use(area) then area := null; end if;
      bed := (bed-'areaPlan') || jsonb_build_object('areaPlan',jsonb_build_object(
        'version',6,'respectAreaSpacing',false,'areas',private.replace_by_id(areas,area_id,area)));
    end if;
    scene := jsonb_set(scene,'{beds}',private.replace_by_id(scene->'beds',bed_id,bed));
  end loop;
  return scene;
end;
$$;

-- The scene, when it is a valid garden. Raises P4511 when it is not, with the
-- composter in the way as its detail.
create function private.checked_scene(scene jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
begin
  if not private.valid_scene(scene) then
    raise exception 'The work would create an invalid garden layout'
      using errcode='P4511', detail=private.composter_in_the_way(scene);
  end if;
  return scene;
end;
$$;

-- The scene after the changes, as a valid garden. Raises as the two functions above.
create function private.apply_changes(scene jsonb, changes jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select private.checked_scene(private.changed_scene(scene, changes))
$$;

-- Whether the changes apply to the scene and leave a valid garden.
create function private.changes_fit(scene jsonb, changes jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  perform private.apply_changes(scene, changes);
  return true;
exception when sqlstate 'P4510' or sqlstate 'P4511' or sqlstate 'P4528' then return false;
end;
$$;

-- The changes that take one change out of a scene that holds it. Work done since
-- on the same thing makes them impossible: they raise P4510 here, or once applied.
-- `was` is the scene before the change, for the crop some transplants replaced.
create function private.opposite_change(scene jsonb, change jsonb, was jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  facet text := change->>'facet'; bed_id text := change->>'bed'; area_id text := change->>'area';
  old_value jsonb := nullif(change->'before','null'); new_value jsonb := nullif(change->'after','null');
  bed jsonb := private.scene_bed(scene,bed_id); area jsonb; crop jsonb; occupied jsonb; bounds jsonb;
  area_was jsonb; gone jsonb;
begin
  select value into area from jsonb_array_elements(private.bed_areas(bed)) where value->>'id'=area_id;
  select value into area_was from jsonb_array_elements(private.bed_areas(private.scene_bed(was,bed_id)))
    where value->>'id'=area_id;
  -- A clearing took out the plants that stood in the area that day, which `was` has.
  if facet='crop' and new_value is null
    and private.position_crop(private.area_crop(area_was)) = private.position_crop(old_value) then
    old_value := private.area_crop(area_was);
  end if;
  -- An area that left with what the change cleared comes back bare, as it was, and takes that again.
  if change ? 'leaves' and area is null then
    select value into area from jsonb_array_elements(private.bed_areas(private.scene_bed(was,bed_id)))
      where value->>'id'=area_id;
    if bed is null or area is null then
      raise exception 'The area is used by later work' using errcode='P4510';
    end if;
    area := case when private.area_planted(area) then private.clear_crop(area) else area end || '{"mulch":[]}';
    return private.single_change('area',bed_id,area_id,null,area)
      || private.single_change(facet,bed_id,area_id,new_value,old_value,
        jsonb_build_object('bed',private.bounds(bed),'area',private.bounds(area)));
  end if;
  crop := private.area_crop(area);
  -- The bed or the area may have been moved or resized since, with what is in it.
  bounds := jsonb_build_object('bed',private.bounds(bed),'area',private.bounds(area));
  if facet in ('garden','composter') then
    return jsonb_build_array(change || jsonb_build_object('before',new_value,'after',old_value));
  elsif facet='bed' and old_value is null then
    if private.bed_areas(bed)<>'[]' or (bed-'areaPlan') is distinct from new_value then
      raise exception 'The bed is used by later work' using errcode='P4510';
    end if;
    return private.single_change('bed',bed_id,null,bed,null);
  elsif facet='area' and old_value is null then
    if crop is not null or area->'mulch' is distinct from '[]' or private.bounds(area) is distinct from new_value then
      raise exception 'The area is used by later work' using errcode='P4510';
    end if;
    return private.single_change('area',bed_id,area_id,area,null);
  elsif facet='prepare-area' then
    return private.single_change('area',bed_id,area_id,new_value,private.bounds(old_value))
      || private.single_change('crop',bed_id,area_id,null,private.area_crop(old_value),
        bounds || jsonb_build_object('area',private.bounds(old_value)));
  elsif facet='plant-removal' then
    -- The plants come back where they stood, with the marks they had.
    occupied := private.occupied_positions(area,new_value);
    select jsonb_agg(value order by value) into gone
      from jsonb_array_elements(private.occupied_positions(area_was,new_value)) where change->'positions' @> value;
    -- Of several areas cleared together, one whose plants were all gone by then was left as it was.
    if gone is null and area_was is not null then return '[]'::jsonb; end if;
    if area is null or gone is null or private.position_crop(crop) is distinct from new_value
      or (area->'widthCm',area->'lengthCm') is distinct from (change#>'{bounds,area,widthCm}',change#>'{bounds,area,lengthCm}')
      or exists (select 1 from jsonb_array_elements(occupied) where gone @> value) then
      raise exception 'The area is used by later work' using errcode='P4510';
    end if;
    select jsonb_agg(value order by value) into occupied from jsonb_array_elements(occupied || gone);
    return private.single_change('crop',bed_id,area_id,crop,new_value
      || case when jsonb_array_length(occupied)=(select count(*) from private.transplant_positions(area)) then '{}'::jsonb
        else jsonb_build_object('occupiedPlantPositions',occupied) end
      || private.spent_plants(jsonb_build_object('spentPlantPositions',coalesce(area->'spentPlantPositions','{}')
        || coalesce((select jsonb_object_agg(key,value) from jsonb_each(area_was->'spentPlantPositions') where gone ? key),'{}')))
      ,bounds);
  elsif facet in ('transplant-positions','crop-sowing') then
    occupied := private.occupied_positions(area,new_value);
    -- Plants marked as spent since are no longer the ones transplanted.
    if private.bounds(area) is distinct from change#>'{bounds,area}' or not occupied @> private.planted_positions(change)
      or exists (select 1 from jsonb_array_elements_text(private.planted_positions(change)) p(id)
        where area->'spentPlantPositions' ? p.id) then
      raise exception 'The transplanted plants changed' using errcode='P4510';
    end if;
    select jsonb_agg(value order by value) into occupied from jsonb_array_elements(occupied)
      where not private.planted_positions(change) @> value;
    if occupied is not null then
      return private.single_change('crop',bed_id,area_id,crop,
        new_value || jsonb_build_object('occupiedPlantPositions',occupied) || private.spent_plants(area),bounds);
    end if;
    select private.area_crop(value) into old_value
      from jsonb_array_elements(private.bed_areas(private.scene_bed(was,bed_id))) where value->>'id'=area_id;
    return private.single_change('crop',bed_id,area_id,crop,
      case when private.position_crop(old_value) is distinct from new_value then old_value end,bounds);
  end if;
  return private.single_change(facet,bed_id,area_id,new_value,old_value,bounds);
end;
$$;

-- The scene without the changes, which it holds; the last made goes first. What
-- comes back is as in `was`, the scene before them. Raises P4510 or P4511 when later
-- work depends on them.
create function private.without_changes(scene jsonb, changes jsonb, was jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  change jsonb;
begin
  for change in select value from jsonb_array_elements(changes) with ordinality a(value,n) order by n desc loop
    scene := private.changed_scene(scene,private.opposite_change(scene,change,was),true);
  end loop;
  return private.checked_scene(scene);
end;
$$;

-- ---------------------------------------------------------------------------
-- The stages of an area
-- ---------------------------------------------------------------------------

-- What an area of a draft says of how it is gone about, not of what stands in the garden: the turns
-- it is planted in, and that its mulch is laid a layer at a time.
create function private.stage_settings() returns text[]
language sql immutable set search_path = '' as $$ select array['succession', 'mulchByLayer'] $$;

-- A document whose areas have none of those settings.
create function private.without_stages(document jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when jsonb_path_exists(document, '$.beds[*].areaPlan.areas[*] ? (exists(@.succession) || exists(@.mulchByLayer))') then
    jsonb_set(document, '{beds}', (
      select jsonb_agg(case when bed ? 'areaPlan' then
        jsonb_set(bed, '{areaPlan,areas}', (select coalesce(jsonb_agg(area - private.stage_settings() order by m), '[]')
          from jsonb_array_elements(bed#>'{areaPlan,areas}') with ordinality as a(area, m))) else bed end order by n)
      from jsonb_array_elements(document->'beds') with ordinality as b(bed, n)))
    else document end
$$;

-- ---------------------------------------------------------------------------
-- Writing the name of a bed
-- ---------------------------------------------------------------------------
-- A bed is known by its id, and its name is a label, written in scenes, in
-- layout changes and in the seedbed's lines (see the bed_names migration).
--
-- Each function writes `p_name` for the bed `p_bed_id` where it is called
-- `p_was`; elsewhere the bed keeps its name. A null `p_bed_id` means every
-- bed and a null `p_was` any name, which two values are compared with when
-- only the names of their beds may differ.

create function private.relabel_bed(bed jsonb, p_bed_id text, p_was text, p_name text) returns jsonb
language sql immutable set search_path = '' as $$
  select case when bed->>'id' = coalesce(p_bed_id, bed->>'id') and bed->>'name' = coalesce(p_was, bed->>'name')
    then jsonb_set(bed, '{name}', to_jsonb(p_name)) else bed end
$$;

create function private.relabel_scene(scene jsonb, p_bed_id text, p_was text, p_name text) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_set(scene, '{beds}', coalesce((
    select jsonb_agg(private.relabel_bed(bed, p_bed_id, p_was, p_name) order by n)
    from jsonb_array_elements(scene->'beds') with ordinality b(bed, n)), '[]'))
$$;

-- Whether a scene differs from the one before at most by the names of its beds, each still a
-- name: what a bed's new name does. The checks of a stored scene pass it without reading the
-- layout again, so a stricter check later cannot stop a rename.
create function private.only_bed_names_differ(scene jsonb, before jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(scene->'beds') = 'array' and jsonb_typeof(before->'beds') = 'array' then
    private.relabel_scene(scene, null, null, '') = private.relabel_scene(before, null, null, '')
    and not exists (select 1 from jsonb_array_elements(scene->'beds') bed
      where jsonb_typeof(bed->'name') is distinct from 'string' or not private.valid_name(bed->>'name'))
  else false end
$$;

-- Layout changes name a bed in the bed they expect and in the one they leave.
create function private.relabel_changes(changes jsonb, p_bed_id text, p_was text, p_name text) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(case when change->>'facet' = 'bed' then change || jsonb_build_object(
      'before', private.relabel_bed(change->'before', p_bed_id, p_was, p_name),
      'after', private.relabel_bed(change->'after', p_bed_id, p_was, p_name)) else change end order by n), changes)
  from jsonb_array_elements(changes) with ordinality c(change, n)
$$;

-- The area a seedbed line supplies: { bedId, bedName, areaId, areaNumber, count }.
create function private.relabel_source(source jsonb, p_bed_id text, p_was text, p_name text) returns jsonb
language sql immutable set search_path = '' as $$
  select case when source->>'bedId' = coalesce(p_bed_id, source->>'bedId')
      and source->>'bedName' = coalesce(p_was, source->>'bedName')
    then jsonb_set(source, '{bedName}', to_jsonb(p_name)) else source end
$$;

create function private.relabel_lines(lines jsonb, p_bed_id text, p_was text, p_name text) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(line || jsonb_build_object('sources', coalesce((
      select jsonb_agg(private.relabel_source(source, p_bed_id, p_was, p_name) order by m)
      from jsonb_array_elements(line->'sources') with ordinality s(source, m)), '[]')) order by n), lines)
  from jsonb_array_elements(lines) with ordinality l(line, n)
$$;

-- Lines without the names of their beds and the numbers of their areas, to
-- compare two of which only these may differ.
create function private.lines_without_labels(lines jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(line || jsonb_build_object('sources', coalesce((
      select jsonb_agg(source - array['bedName', 'areaNumber'] order by m)
      from jsonb_array_elements(line->'sources') with ordinality s(source, m)), '[]')) order by n), lines)
  from jsonb_array_elements(lines) with ordinality l(line, n)
$$;
