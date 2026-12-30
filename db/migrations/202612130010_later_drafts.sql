-- Later drafts: a change to the areas of a draft reaches the open drafts made after it.
--
-- A draft made from another, or from the garden as recorded, starts as a copy, and its
-- areas keep their ids. While an area is still the same in both, it follows the earlier
-- draft; once it was changed in the later one, it is that draft's own. Nothing goes the
-- other way, and a draft that is closed, or recorded as a whole, stays as it is.

-- ---------------------------------------------------------------------------
-- One bed
-- ---------------------------------------------------------------------------

-- The area `mine` of a later draft after the earlier one changed it from `was` to `now`:
-- null when it goes, and `mine` when it is no longer the same area. A record holds
-- neither turns nor mulch laid by layer, so a draft made from one lacks them: each is compared on its own.
create function private.followed_area(mine jsonb, was jsonb, now jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when mine - private.stage_settings() is distinct from was - private.stage_settings() then mine
    when now is null then null
    else (now - private.stage_settings()) || coalesce((
      select jsonb_object_agg(setting, kept)
      from unnest(private.stage_settings()) setting cross join lateral (
        select case when mine->setting is distinct from was->setting then mine->setting else now->setting end as kept) own
      where kept is not null and (setting <> 'succession' or now->>'kind' = 'rows')), '{}') end
$$;

-- The bed `mine` of a later draft after the earlier one changed it from `was` to `now`:
-- { areas, followed, missed }, with the ids of the areas that followed and the areas that
-- found no room. An area without room stays as it was, and so does what had to go to
-- make room for it. A bed that was given another size moved its own areas with it, so
-- it is no change to them.
create function private.followed_bed(mine jsonb, was jsonb, now jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  -- By area: { before, after }, where a new area has no before and one that goes no after.
  changed jsonb := '{}'; missed jsonb := '[]'; kept jsonb; areas jsonb; refused text; blocked jsonb;
begin
  if (was->'widthCm', was->'lengthCm') is distinct from (now->'widthCm', now->'lengthCm') then return null; end if;
  select coalesce(jsonb_object_agg(id, jsonb_build_object('before', own, 'after', next)), '{}') into changed from (
    select own->>'id' as id, own, private.followed_area(own, old, new) as next
      from jsonb_array_elements(private.bed_areas(mine)) own
      join jsonb_array_elements(private.bed_areas(was)) old on old->>'id' = own->>'id'
      left join jsonb_array_elements(private.bed_areas(now)) new on new->>'id' = own->>'id'
      where new is distinct from old
    union all
    select new->>'id', null, new from jsonb_array_elements(private.bed_areas(now)) new
      where not exists (select 1 from jsonb_array_elements(private.bed_areas(was) || private.bed_areas(mine)) known
        where known->>'id' = new->>'id')) found
  where next is distinct from own;
  if changed = '{}' then return null; end if;
  select coalesce(jsonb_agg(own), '[]') into kept from jsonb_array_elements(private.bed_areas(mine)) own
    where not changed ? (own->>'id');

  loop
    select kept || coalesce(jsonb_agg(value->'after') filter (where value->'after' <> 'null'), '[]') into areas
      from jsonb_each(changed);
    -- A changed or new area out of the bed, or over another one.
    select item.key, item.value->'after' into refused, blocked from jsonb_each(changed) item
      where item.value->'after' <> 'null' and (
        (item.value#>>'{after,xCm}')::numeric + (item.value#>>'{after,widthCm}')::numeric > (mine->>'widthCm')::numeric
        or (item.value#>>'{after,yCm}')::numeric + (item.value#>>'{after,lengthCm}')::numeric > (mine->>'lengthCm')::numeric
        or exists (select 1 from jsonb_array_elements(areas) other
          where other->>'id' <> item.key and private.overlaps(item.value->'after', other)))
      order by item.key limit 1;
    exit when refused is null;
    missed := missed || jsonb_build_array(blocked);
    -- It stays as it was, with those that went from its place.
    select kept || coalesce(jsonb_agg(value->'before') filter (where value->'before' <> 'null'), '[]') into kept
      from jsonb_each(changed) where key = refused
        or (value->'after' = 'null' and private.overlaps(value->'before', blocked));
    select coalesce(jsonb_object_agg(key, value), '{}') into changed from jsonb_each(changed)
      where key <> refused and not (value->'after' = 'null' and private.overlaps(value->'before', blocked));
  end loop;
  return jsonb_build_object('areas', areas, 'missed', missed,
    'followed', (select coalesce(jsonb_agg(key), '[]') from jsonb_object_keys(changed) key));
end;
$$;

-- ---------------------------------------------------------------------------
-- One draft
-- ---------------------------------------------------------------------------

create function private.area_crop_keys(scene jsonb, p_bed_id text, p_area_id text) returns setof text
language sql immutable set search_path = '' as $$
  select private.seedbed_crop_key(component->'crop')
  from jsonb_array_elements(private.bed_areas(private.scene_bed(scene, p_bed_id))) area
    cross join lateral jsonb_array_elements(private.pattern_components(area)) component
  where area->>'id' = p_area_id and area->>'kind' = 'rows'
$$;

-- The seedbed links of a later draft whose areas followed: those of a crop that is gone
-- go, and a crop that is new to its area has the link of the earlier draft.
create function private.followed_links(document jsonb, before jsonb, now jsonb, followed jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  with links as (
    select link, n from jsonb_array_elements(coalesce(before#>'{seedbed,links}', '[]')) with ordinality l(link, n)
    union all
    select link, null from jsonb_array_elements(coalesce(now#>'{seedbed,links}', '[]')) link
    where followed @> jsonb_build_array(link->'areaId')
      and not link->>'cropKey' in (select private.area_crop_keys(before, link->>'bedId', link->>'areaId'))
  ), current as (
    select coalesce(jsonb_agg(link order by n, link::text), '[]') as links from links
    where link->>'cropKey' in (select private.area_crop_keys(document, link->>'bedId', link->>'areaId'))
  )
  select case when document ? 'seedbed' or links <> '[]' then jsonb_set(document, '{seedbed}',
    coalesce(document->'seedbed', '{"manual":[]}') || jsonb_build_object('links', links)) else document end
  from current
$$;

-- The document of a later draft after the earlier one went from `was` to `now`:
-- { document, missed }, with { bedId, area } for each area that found no room; null when
-- the change does not concern it.
create function private.followed_document(mine jsonb, was jsonb, now jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  bed jsonb; next_bed jsonb; old_bed jsonb; result jsonb; beds jsonb := '[]'; followed jsonb := '[]'; missed jsonb := '[]';
  document jsonb;
begin
  for bed in select value from jsonb_array_elements(mine->'beds') loop
    old_bed := private.scene_bed(was, bed->>'id'); next_bed := private.scene_bed(now, bed->>'id');
    result := case when old_bed is not null and next_bed ? 'areaPlan' then private.followed_bed(bed, old_bed, next_bed) end;
    if result is not null then
      bed := bed || jsonb_build_object('areaPlan', (next_bed->'areaPlan') || jsonb_build_object('areas', result->'areas'));
      followed := followed || (result->'followed');
      missed := missed || (select coalesce(jsonb_agg(jsonb_build_object('bedId', bed->'id', 'area', area)), '[]')
        from jsonb_array_elements(result->'missed') area);
    end if;
    beds := beds || jsonb_build_array(bed);
  end loop;
  if followed = '[]' then
    return case when missed <> '[]' then jsonb_build_object('document', mine, 'missed', missed) end;
  end if;
  document := private.followed_links(jsonb_set(mine, '{beds}', beds), mine, now, followed);
  -- Whatever else the two drafts differ in, an earlier draft can always be saved.
  if not private.valid_scene(document) or (document ? 'seedbed' and not private.seedbed_links_current(document)) then
    return null;
  end if;
  return jsonb_build_object('document', document, 'missed', missed);
end;
$$;

-- ---------------------------------------------------------------------------
-- The later drafts
-- ---------------------------------------------------------------------------

-- What the later draft last took of `was`: the areas that found no room are still as they
-- are in `later`, or not there, so the next change tries them again.
create function private.last_followed(was jsonb, later jsonb, missed jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_set(was, '{beds}', coalesce((
    select jsonb_agg(case when bed ? 'areaPlan' then jsonb_set(bed, '{areaPlan,areas}', coalesce((
        select jsonb_agg(coalesce(own, area) order by n)
        from jsonb_array_elements(private.bed_areas(bed)) with ordinality a(area, n)
          cross join lateral (select missed @> jsonb_build_array(jsonb_build_object('area',
            jsonb_build_object('id', area->'id'))) as waits) state
          left join lateral jsonb_array_elements(private.bed_areas(private.scene_bed(later, bed->>'id'))) own
            on waits and own->>'id' = area->>'id'
        where not waits or own is not null), '[]')) else bed end order by m)
    from jsonb_array_elements(was->'beds') with ordinality b(bed, m)), '[]'))
$$;

-- Takes a change of the areas of `draft`, whose document was `was`, to the open drafts
-- made after it. One that changes has a new version, as after any other save, so an
-- editor that holds the old one is refused. The areas without room are kept with the
-- draft until it is saved next, for its page to name them.
create function private.follow_in_later_drafts(draft public.garden_drafts, was jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  later public.garden_drafts; result jsonb; waiting jsonb; missed jsonb; from_draft constant jsonb := jsonb_build_object(
    'draftId', draft.id, 'title', draft.title);
begin
  if was->'beds' = draft.document->'beds' then return; end if;
  for later in select * from public.garden_drafts d where d.garden_id = draft.garden_id and d.closed_at is null
    and (d.created_at, d.id) > (draft.created_at, draft.id) order by d.created_at, d.id for update loop
    if private.draft_version_recorded(later.garden_id, later.id, later.version) then continue; end if;
    select coalesce(jsonb_agg(item) filter (where item->>'draftId' = draft.id::text), '[]'),
      coalesce(jsonb_agg(item) filter (where item->>'draftId' is distinct from draft.id::text), '[]') into waiting, missed
      from jsonb_array_elements(later.missed_areas) item;
    result := private.followed_document(later.document, private.last_followed(was, later.document, waiting), draft.document);
    missed := missed || (select coalesce(jsonb_agg(item || from_draft), '[]')
      from jsonb_array_elements(coalesce(result->'missed', '[]')) item);
    if coalesce(result->'document', later.document) <> later.document then
      update public.garden_drafts set document = result->'document', missed_areas = missed,
        version = version + 1, updated_at = now()
      where id = later.id;
    elsif missed <> later.missed_areas then
      update public.garden_drafts set missed_areas = missed where id = later.id;
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- The garden as recorded
-- ---------------------------------------------------------------------------
--
-- A draft is the garden as recorded plus what it changes. So when the recorded garden
-- changes, by work done or taken back, by a harvest or by a record corrected or deleted,
-- every open draft takes the change wherever it was still as the garden was; where it was
-- already different it stays, as its own plan.
--
-- Work comes from a draft, which has it already. The drafts made after that one follow it
-- as above, and may well mean to go back to the garden as it was: one that clears in winter
-- what the autumn draft plants is as bare as the garden before the planting. Of such work
-- they take only the plants that went or came back.

-- What an area is planted with, for telling whether two areas are planted alike: without
-- its plants, its turns and its layers. Bare ground is its kind.
create function private.planting(area jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(private.position_crop(private.area_crop(area)) - private.stage_settings(),
    jsonb_build_object('kind', area->'kind', 'purpose', area->'purpose', 'prepared', area->'prepared'))
$$;

-- Whether two areas are one planting of one size, so that a plant of one stands at the same
-- place in the other.
create function private.same_planting(a jsonb, b jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select (a->'widthCm', a->'lengthCm') is not distinct from (b->'widthCm', b->'lengthCm')
    and private.planting(a) = private.planting(b)
$$;

-- The rows area `mine` of a draft once the plants of the same planting went from those of
-- `was` to those of `now` in the garden: the places freed there are empty in the draft,
-- which no longer takes their plants out, and the plants that came back are in it again.
-- The places are listed in order, as everywhere, and not at all when every one is planted.
create function private.followed_positions(mine jsonb, was jsonb, now jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  own jsonb := private.occupied_positions(mine, private.position_crop(private.area_crop(mine)));
  before jsonb := private.occupied_positions(was, private.position_crop(private.area_crop(was)));
  after jsonb := private.occupied_positions(now, private.position_crop(private.area_crop(now)));
  next jsonb; removed jsonb; result jsonb;
begin
  if mine->>'kind' is distinct from 'rows' or (before @> after and after @> before) then return mine; end if;
  select coalesce(jsonb_agg(place order by place), '[]') into next from (
    select value as place from jsonb_array_elements(own) where after @> value or not before @> value
    union
    select value from jsonb_array_elements(after) where not before @> value) kept;
  select jsonb_agg(value order by value) into removed from jsonb_array_elements(mine->'removedPlantPositions')
    where after @> value or not before @> value;
  result := mine - array['occupiedPlantPositions', 'removedPlantPositions'];
  if next @> after and after @> next then
    -- The same plants as the garden, said the same way.
    if now ? 'occupiedPlantPositions' then
      result := result || jsonb_build_object('occupiedPlantPositions', now->'occupiedPlantPositions');
    end if;
  elsif jsonb_array_length(next) < (select count(*) from private.transplant_positions(mine)) then
    result := result || jsonb_build_object('occupiedPlantPositions', next);
  end if;
  return result || case when removed is null then '{}'::jsonb else jsonb_build_object('removedPlantPositions', removed) end;
end;
$$;

-- `item` with `field` as `source` has it: the same value, or none.
create function private.with_field_of(item jsonb, source jsonb, field text) returns jsonb
language sql immutable set search_path = '' as $$
  select (item - field) || case when source ? field then jsonb_build_object(field, source->field) else '{}'::jsonb end
$$;

-- The area `mine` of a draft after the garden went from `was` to `now` there: null when it
-- goes. Its place, its mulch, its name and its planting each follow on their own, where the
-- draft had them as the garden did. A planting that stays follows plant by plant; with
-- `plants_only` nothing else does.
create function private.followed_recorded_area(mine jsonb, was jsonb, now jsonb, plants_only boolean) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  same_place boolean := private.bounds(mine) = private.bounds(was);
  same_mulch boolean := coalesce(mine->'mulch', '[]') = coalesce(was->'mulch', '[]');
  same_planting boolean := private.same_planting(mine, was);
  stays boolean := coalesce(private.same_planting(now, was), false);
  result jsonb := mine;
begin
  if plants_only then
    return case when same_planting and stays then private.followed_positions(mine, was, now) else mine end;
  end if;
  if now is null then
    return case when same_place and same_mulch and same_planting then null else mine end;
  end if;
  if same_place then result := result || private.bounds(now); end if;
  if same_mulch then result := private.with_field_of(result, now, 'mulch'); end if;
  if mine->'name' is not distinct from was->'name' then result := private.with_field_of(result, now, 'name'); end if;
  if not same_planting then return result; end if;
  if stays then return private.followed_positions(result, was, now); end if;
  -- Another planting, or none. One of another size needs the place of the garden's area.
  if not same_place and (now->'widthCm', now->'lengthCm') is distinct from (was->'widthCm', was->'lengthCm') then
    return result;
  end if;
  -- The marks stay with the garden, the turns were of the planting that went, and the
  -- layers laid one by one are the draft's.
  return private.with_field_of(
    (result - array(select jsonb_object_keys(coalesce(private.area_crop(mine), '{}'))) - array['kind', 'purpose', 'prepared'])
      || (now - array['id', 'name', 'xCm', 'yCm', 'widthCm', 'lengthCm', 'mulch', 'spentPlantPositions'] - private.stage_settings()),
    mine, 'mulchByLayer');
end;
$$;

-- A bed or an area as a draft takes it from the garden: without the marks of spent plants,
-- which are the garden's alone.
create function private.without_marks(item jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when item ? 'areaPlan' then jsonb_set(item, '{areaPlan,areas}', coalesce((
      select jsonb_agg(area - 'spentPlantPositions' order by n)
      from jsonb_array_elements(item#>'{areaPlan,areas}') with ordinality a(area, n)), '[]'))
    else item - 'spentPlantPositions' end
$$;

-- The fields of `mine` that it had as `was` did and that `now` has otherwise, as
-- { set, unset }; null when there is none. `apart` are the fields that are not compared.
create function private.followed_fields(mine jsonb, was jsonb, now jsonb, apart text[]) returns jsonb
language sql immutable set search_path = '' as $$
  select case when count(*) > 0 then jsonb_build_object(
    'set', coalesce(jsonb_object_agg(field, now->field) filter (where now ? field), '{}'),
    'unset', coalesce(jsonb_agg(field) filter (where not now ? field), '[]')) end
  from jsonb_object_keys(was || now) field
  where field <> all(apart) and mine->field is not distinct from was->field and now->field is distinct from was->field
$$;

-- What the bed `mine` of a draft takes of the garden's bed that went from `was` to `now`,
-- as a list of changes (see private.recorded_changes).
create function private.recorded_bed_changes(mine jsonb, was jsonb, now jsonb, plants_only boolean) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  found jsonb := '[]'; fields jsonb; area jsonb; next jsonb;
  settings constant jsonb := (now->'areaPlan') - 'areas';
begin
  if not plants_only then
    fields := private.followed_fields(mine, was, now, array['id', 'areaPlan']);
    if fields is not null then
      found := found || jsonb_build_object('kind', 'frame', 'id', mine->'id', 'value', fields, 'name', now->'name');
    end if;
    fields := private.followed_fields(mine->'areaPlan', was->'areaPlan', now->'areaPlan', array['areas']);
    if fields is not null then
      found := found || jsonb_build_object('kind', 'plan', 'id', mine->'id', 'value', fields);
    end if;
  end if;
  for area, next in
    select own, private.followed_recorded_area(own, old, new, plants_only)
    from jsonb_array_elements(private.bed_areas(mine)) own
    join jsonb_array_elements(private.bed_areas(was)) old on old->>'id' = own->>'id'
    left join jsonb_array_elements(private.bed_areas(now)) new on new->>'id' = own->>'id'
    where new is distinct from old
  loop
    if next is distinct from area then
      found := found || jsonb_build_object('kind', 'area', 'bedId', mine->'id', 'id', area->'id', 'value', next);
    end if;
  end loop;
  if plants_only then return found; end if;
  return found || coalesce((
    select jsonb_agg(jsonb_build_object('kind', 'area', 'bedId', mine->'id', 'id', new->'id',
      'value', private.without_marks(new), 'plan', settings) order by n)
    from jsonb_array_elements(private.bed_areas(now)) with ordinality a(new, n)
    where not exists (select 1 from jsonb_array_elements(private.bed_areas(was) || private.bed_areas(mine)) known
      where known->>'id' = new->>'id')), '[]');
end;
$$;

-- What a draft takes of the garden that went from `was` to `now`, as a list of
-- { kind, bedId?, id?, value }: the size of the garden, beds and composters that are new or
-- gone (`value` is what they become, null when they go), the fields of a bed (`frame`) and of
-- its plan as { set, unset }, and areas. What goes comes first, so that it makes room. With
-- `plants_only`, only the plants of the areas.
create function private.recorded_changes(mine jsonb, was jsonb, now jsonb, plants_only boolean) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  found jsonb := '[]'; bed jsonb; old_bed jsonb; new_bed jsonb;
  bins constant jsonb := coalesce(mine->'composters', '[]'); old_bins constant jsonb := coalesce(was->'composters', '[]');
  new_bins constant jsonb := coalesce(now->'composters', '[]');
begin
  if not plants_only and mine->'dimensions' = was->'dimensions' and now->'dimensions' <> was->'dimensions' then
    found := found || jsonb_build_object('kind', 'garden', 'value', now->'dimensions');
  end if;
  for bed in select value from jsonb_array_elements(mine->'beds') loop
    old_bed := private.scene_bed(was, bed->>'id'); new_bed := private.scene_bed(now, bed->>'id');
    if old_bed is null or new_bed is not distinct from old_bed then continue; end if;
    if new_bed is not null then
      found := found || private.recorded_bed_changes(bed, old_bed, new_bed, plants_only);
    -- A bed the garden lost goes from a draft that had it as it was.
    elsif not plants_only and bed - 'areaPlan' = old_bed - 'areaPlan' and not exists (
      select 1 from jsonb_array_elements(private.bed_areas(bed)) own
      full join jsonb_array_elements(private.bed_areas(old_bed)) old on old->>'id' = own->>'id'
      where own is null or old is null or private.followed_recorded_area(own, old, null, false) is not null) then
      found := found || jsonb_build_object('kind', 'bed', 'id', bed->'id', 'value', null);
    end if;
  end loop;
  if plants_only then return found; end if;
  found := found || coalesce((
    select jsonb_agg(jsonb_build_object('kind', 'bed', 'id', new->'id', 'value', private.without_marks(new)) order by n)
    from jsonb_array_elements(now->'beds') with ordinality b(new, n)
    where private.scene_bed(was, new->>'id') is null and private.scene_bed(mine, new->>'id') is null), '[]');
  found := found || coalesce((
    select jsonb_agg(jsonb_build_object('kind', 'composter', 'id', coalesce(old->'id', new->'id'), 'value', new)
      order by coalesce(old->>'id', new->>'id'))
    from jsonb_array_elements(old_bins) old full join jsonb_array_elements(new_bins) new on new->>'id' = old->>'id'
      left join jsonb_array_elements(bins) own on own->>'id' = coalesce(old->>'id', new->>'id')
    where new is distinct from old and own is not distinct from old), '[]');
  return (select coalesce(jsonb_agg(item order by item->'value' <> 'null', n), '[]')
    from jsonb_array_elements(found) with ordinality f(item, n));
end;
$$;

-- A draft with one change of the garden taken in. Its seedbed keeps the links to the crops
-- it still has.
create function private.with_recorded_change(document jsonb, change jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  result jsonb := document; bed jsonb := private.scene_bed(document, coalesce(change->>'bedId', change->>'id'));
  plan jsonb; id text := change->>'id'; value jsonb := nullif(change->'value', 'null');
begin
  case change->>'kind'
    when 'garden' then result := jsonb_set(result, '{dimensions}', value);
    when 'composter' then
      result := jsonb_set(result, '{composters}', private.replace_by_id(coalesce(result->'composters', '[]'), id, value));
    when 'bed' then bed := value;
    when 'frame' then bed := (bed - array(select jsonb_array_elements_text(value->'unset'))) || (value->'set');
    when 'plan' then
      bed := jsonb_set(bed, '{areaPlan}', ((bed->'areaPlan') - array(select jsonb_array_elements_text(value->'unset')))
        || (value->'set'));
    else
      -- A bed without areas yet takes the plan of the garden's bed for the new one.
      plan := coalesce(bed->'areaPlan', change->'plan');
      if plan is not null then
        bed := bed || jsonb_build_object('areaPlan', plan || jsonb_build_object('areas', private.replace_by_id(
          private.bed_areas(bed), id, value)));
      end if;
  end case;
  if change->>'kind' not in ('garden', 'composter') then
    if bed is null and value is not null then return document; end if;
    result := jsonb_set(result, '{beds}', private.replace_by_id(result->'beds', coalesce(change->>'bedId', id), bed));
  end if;
  if result ? 'seedbed' then
    result := jsonb_set(result, '{seedbed,links}', coalesce((
      select jsonb_agg(link order by n) from jsonb_array_elements(coalesce(result#>'{seedbed,links}', '[]')) with ordinality l(link, n)
      where link->>'cropKey' in (select private.area_crop_keys(result, link->>'bedId', link->>'areaId'))), '[]'));
  end if;
  return result;
end;
$$;

-- Whether a document can be a draft's: the check of the table (private.check_draft_document)
-- on what following the garden may change.
create function private.draft_fits(document jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select private.valid_scene(document) and (not document ? 'seedbed' or private.seedbed_links_current(document))
$$;

-- The document of a draft after the garden went from `was` to `now`: { document, missed },
-- with what found no room in it; null when nothing concerns it. Everything is taken
-- together when it fits. Otherwise each change is tried on its own, again while any fits:
-- what the draft has in the way stays, and so does what could not make room.
create function private.followed_recorded(mine jsonb, was jsonb, now jsonb, plants_only boolean) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  changes jsonb := private.recorded_changes(mine, was, now, plants_only); change jsonb; document jsonb := mine;
  tried jsonb; waiting jsonb; progress boolean;
begin
  if changes = '[]' then return null; end if;
  for change in select value from jsonb_array_elements(changes) loop
    document := private.with_recorded_change(document, change);
  end loop;
  if private.draft_fits(document) then return jsonb_build_object('document', document, 'missed', '[]'::jsonb); end if;
  document := mine;
  loop
    waiting := '[]'; progress := false;
    for change in select value from jsonb_array_elements(changes) loop
      tried := private.with_recorded_change(document, change);
      if tried <> document and private.draft_fits(tried) then
        document := tried; progress := true;
      else
        waiting := waiting || jsonb_build_array(change);
      end if;
    end loop;
    changes := waiting;
    exit when not progress or changes = '[]';
  end loop;
  -- Named by what the page of the draft can say: an area, or the name of a bed or a composter.
  return jsonb_build_object('document', document, 'missed', coalesce((
    select jsonb_agg(jsonb_build_object('recorded', true, 'kind', item->'kind')
      || jsonb_strip_nulls(jsonb_build_object('bedId', item->'bedId', 'name', coalesce(item->'name', item#>'{value,name}')))
      || case when item->>'kind' = 'area' then jsonb_build_object('area', item->'value') else '{}'::jsonb end order by n)
    from jsonb_array_elements(changes) with ordinality c(item, n)
    where item->'value' <> 'null' and item->>'kind' <> 'plan'), '[]'));
end;
$$;

-- The garden as recorded now, or as it is before its first record.
create function private.recorded_scene(garden public.gardens) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce((private.latest_record(garden.id)).scene, private.empty_scene(garden))
$$;

-- Takes what changed in the recorded garden since it was `was` to the open drafts, but the
-- one the work came from, `source`. Of its work, done or taken back, the drafts made after
-- it take the plants alone; a correction of what it recorded is not its work, and reaches
-- them whole. One that changes has a new version, as after any other
-- save, so an editor that holds the old one is refused; what was planned or recorded from
-- the version before was made from the same plan, so it goes with it. What found no room
-- is kept with the draft until it is saved next, for its page to name it. A draft recorded
-- as a whole says how the garden was, and stays.
create function private.follow_recorded(
  garden public.gardens, was jsonb, source uuid default null, its_work boolean default true
) returns void
language plpgsql set search_path = '' as $$
declare
  latest jsonb := private.recorded_scene(garden); draft public.garden_drafts; origin public.garden_drafts;
  result jsonb; missed jsonb;
begin
  if was is null or was = latest then return; end if;
  select * into origin from public.garden_drafts where id = source;
  for draft in select * from public.garden_drafts d where d.garden_id = garden.id and d.closed_at is null
    and d.id is distinct from source order by d.created_at, d.id for update loop
    if private.draft_version_recorded(draft.garden_id, draft.id, draft.version) then continue; end if;
    result := private.followed_recorded(draft.document, was, latest,
      coalesce(its_work and (draft.created_at, draft.id) > (origin.created_at, origin.id), false));
    if result is null then continue; end if;
    -- What waits again is named once.
    select coalesce(jsonb_agg(item order by n), '[]') || (result->'missed') into missed
      from jsonb_array_elements(draft.missed_areas) with ordinality m(item, n)
      where not exists (select 1 from jsonb_array_elements(result->'missed') again
        where item->'recorded' = again->'recorded' and item->'kind' = again->'kind'
          and coalesce(item#>'{area,id}', item->'name') is not distinct from coalesce(again#>'{area,id}', again->'name'));
    if result->'document' <> draft.document then
      update public.garden_drafts set document = result->'document', missed_areas = missed,
        version = version + 1, updated_at = now()
      where id = draft.id;
      update public.garden_activities set source_draft_version = draft.version + 1
      where source_draft_id = draft.id and source_draft_version = draft.version;
      update public.garden_records set source_draft_version = draft.version + 1
      where source_draft_id = draft.id and source_draft_version = draft.version;
    elsif missed <> draft.missed_areas then
      update public.garden_drafts set missed_areas = missed where id = draft.id;
    end if;
  end loop;
end;
$$;
