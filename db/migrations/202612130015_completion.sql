-- Completion: marking an activity as done.
--
-- Completing an activity applies its frozen changes to the garden as last
-- recorded and writes the result as a new record. Seedbed activities also move
-- seedling stock.
-- An activity can also be recorded as done straight from a draft, without
-- having been scheduled first. Undoing a completed one takes its changes out of
-- the garden again, on its day and on every later one.

-- The changes of a green manure cut, worked out when it is recorded: the
-- sown mixture leaves the area and its cuttings stay as a mulch layer. The
-- area must still hold the green manure exactly as it was sown.
create function private.green_manure_cut_changes(activity public.garden_activities, scene jsonb, cut_date date) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  sowing public.garden_activities; sowing_record public.garden_records;
  sowing_change jsonb; bed jsonb; area jsonb; layers jsonb; bounds jsonb;
begin
  select * into sowing from public.garden_activities
    where id=activity.green_manure_sowing_id and garden_id=activity.garden_id;
  if sowing.status is distinct from 'completed' or cut_date<sowing.completed_date then
    raise exception 'Record the linked sowing first' using errcode='P4515';
  end if;
  select * into sowing_record from public.garden_records where id=sowing.completion_record_id and deleted_at is null;
  if not found or cut_date<sowing_record.record_date then
    raise exception 'The linked sowing record changed' using errcode='P4518';
  end if;
  sowing_change := sowing.activity_changes->0;
  bed := private.scene_bed(scene,activity.bed_id);
  select value into area from jsonb_array_elements(private.bed_areas(bed)) where value->>'id'=activity.area_id;
  bounds := jsonb_build_object('bed',private.bounds(bed),'area',private.bounds(area));
  if private.area_crop(area) is distinct from sowing_change->'after'
    or bounds is distinct from sowing_change->'bounds'
    or exists (
      select 1 from public.garden_records h
      where h.garden_id=activity.garden_id and h.deleted_at is null
        and (h.record_date,h.record_order)>=(sowing_record.record_date,sowing_record.record_order)
        and not exists (
          select 1 from jsonb_array_elements(private.bed_areas(private.scene_bed(h.scene,activity.bed_id))) a
          where a->>'id'=activity.area_id and private.area_crop(a)=sowing_change->'after'
        )
    ) then
    raise exception 'The recorded green manure changed' using errcode='P4518';
  end if;
  layers := area->'mulch';
  if jsonb_array_length(layers)>=8 then
    raise exception 'Make room for another mulch layer' using errcode='P4517';
  end if;
  return private.single_change('crop',activity.bed_id,activity.area_id,sowing_change->'after',null,bounds)
    || private.single_change('mulch',activity.bed_id,activity.area_id,layers,
      layers || jsonb_build_array(jsonb_build_object('id',activity.id,'material',activity.green_manure_cut->'material')),bounds);
end;
$$;

-- Writes the record of a completed activity, or returns null when the activity
-- changes nothing in the garden. Work done before the date of the latest record goes
-- after the other work of its day, and into every later record too, as those hold the
-- whole garden. It is refused (P4512) when the garden of that day was not ready for it,
-- when later work changed the same thing, or when the place was recorded later without
-- any work, from a draft: that says how it was then. It is refused (P4529) when all that
-- stands in its way is an area its plan no longer has, still to clear of plants or mulch.
create function private.record_activity(
  garden public.gardens, activity public.garden_activities, p_completed_date date, p_notes text, p_request_id uuid
) returns public.garden_records
language plpgsql set search_path = '' as $$
declare
  before public.garden_records; later public.garden_records; result public.garden_records;
  scene jsonb; changes jsonb := activity.activity_changes; garden_was jsonb;
begin
  if changes = '[]'::jsonb and activity.green_manure_cut is null then return null; end if;
  garden_was := private.recorded_scene(garden);
  before := private.latest_record(garden.id, p_completed_date);
  scene := coalesce(before.scene, private.empty_scene(garden));
  if activity.green_manure_cut is not null then
    changes := private.green_manure_cut_changes(activity, scene, p_completed_date);
  end if;
  begin
    scene := private.apply_changes(scene, changes);
    for later in select * from public.garden_records
      where garden_id = garden.id and deleted_at is null and record_date > p_completed_date
      order by record_date, record_order loop
      if later.activity_planned_date is null and later.plant_outcome is null and (later.bed_id is null
        or changes @> jsonb_build_array(jsonb_build_object('bed', later.bed_id))) then
        raise exception 'The place was recorded later' using errcode = 'P4510';
      end if;
      update public.garden_records r set version = r.version + 1, updated_at = now(),
        scene = private.apply_changes(later.scene, changes)
      where r.id = later.id;
    end loop;
  exception when sqlstate 'P4510' or sqlstate 'P4511' or sqlstate 'P4513' then
    if sqlstate = 'P4511' and activity.planned_snapshot is not null and private.changes_fit(private.without_leaving_areas(
      coalesce(before.scene, private.empty_scene(garden)), activity.planned_snapshot), changes) then
      raise exception 'Clear the area that goes first' using errcode = 'P4529';
    end if;
    if (private.latest_record(garden.id)).record_date > p_completed_date then
      raise exception 'Later work changed the same place' using errcode = 'P4512';
    end if;
    raise;
  end;
  insert into public.garden_records(id, garden_id, record_date, title, area_numbers, notes, scene, actor_id, kind, bed_id,
    activity_planned_date, last_request_id, last_request_actor, source_draft_id, source_draft_version)
  values (gen_random_uuid(), garden.id, p_completed_date, activity.title, activity.area_numbers, p_notes, scene, (select auth.uid()),
    case when activity.bed_id is null then 'layout' else 'bed' end, activity.bed_id,
    activity.planned_date, p_request_id, (select auth.uid()), activity.source_draft_id, activity.source_draft_version)
  returning * into result;
  -- The other open drafts take the work (see the later_drafts migration).
  perform private.follow_recorded(garden, garden_was, activity.source_draft_id);
  return result;
end;
$$;

-- What completing work answers: the activity, and the record it made, or null
-- when it changed nothing in the garden. A retry gets the same.
create function private.completion_result(activity public.garden_activities) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('activity', to_jsonb(activity), 'record',
    (select to_jsonb(r) from public.garden_records r where r.id = activity.completion_record_id))
$$;

-- Completes a planned activity. `p_actual` depends on the activity:
--   seedbed sowing     [{ actual, lost: 0, discarded: 0 }], one per seedbed line
--   transplant         [{ actual, lost, discarded }], one per line
--   transplant batch   [{ positions, actual, lost, discarded, seedbedCount? }]
--   anything else      nothing
-- `p_photo_paths` are the photos of the work, already uploaded, in their order.
-- `p_amendments` are the materials really spread, as the planner writes them;
-- null when they are the planned ones.
create function public.complete_garden_activity(
  p_garden_id uuid, p_activity_id uuid, p_expected_version bigint, p_request_id uuid, p_completed_date date,
  p_time_zone text, p_notes text, p_confirmed boolean, p_actual jsonb default null, p_photo_paths text[] default '{}',
  p_amendments jsonb default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; activity public.garden_activities; recorded public.garden_records;
  given jsonb := nullif(p_actual, 'null'::jsonb);
  done_notes text := btrim(coalesce(p_notes, ''));
  hash text;
  -- Seedbed quantities.
  batch jsonb; actual jsonb; line jsonb; field text; quantity numeric; index_no integer;
  sowing boolean; confirmed_total numeric := 0; seedbed_changes jsonb := '[]';
  planted jsonb; home_grown numeric; planned_home_grown integer;
begin
  garden := private.lock_garden(p_garden_id);
  if p_activity_id is null or p_request_id is null or p_expected_version is null or p_completed_date is null
    or p_completed_date not between date '0001-01-01' and date '9999-12-31'
    or not private.valid_notes(coalesce(p_notes, '')) or p_confirmed is distinct from true then
    raise exception 'Review and confirm the completed work' using errcode = '22023';
  end if;
  perform private.check_not_future(p_completed_date, p_time_zone);
  select * into activity from public.garden_activities where garden_id = garden.id and id = p_activity_id for update;
  if not found then raise exception 'Activity unavailable' using errcode = 'P0002'; end if;
  hash := private.request_hash(jsonb_build_array('complete', p_completed_date, done_notes, given, p_photo_paths,
    p_amendments));
  if private.replayed(p_request_id, hash, activity.last_request_id, activity.last_request_actor,
    activity.last_request_hash) then return private.completion_result(activity); end if;
  if activity.version <> p_expected_version or activity.status <> 'planned' then
    raise exception 'Activity changed; review again' using errcode = '40001';
  end if;

  if activity.seedbed_lines is not null then
    if jsonb_typeof(given) is distinct from 'array' then
      raise exception 'Check the actual seedbed quantities' using errcode = 'P4502';
    end if;
    batch := activity.activity_changes#>'{0,transplantBatch}';
    if batch is not null then
      -- A transplant batch: some of its positions were planted, with seedlings
      -- from the seedbed, bought in, or both.
      actual := given->0;
      planted := actual->'positions';
      if jsonb_array_length(given)<>1 or jsonb_typeof(planted) is distinct from 'array' then
        raise exception 'Choose the positions you actually transplanted' using errcode='P4525';
      end if;
      if jsonb_array_length(planted)=0 or not (batch->'positions' @> planted)
        or (select count(distinct value) from jsonb_array_elements(planted))<>jsonb_array_length(planted)
        or actual->'actual' is distinct from to_jsonb(jsonb_array_length(planted)) then
        raise exception 'Review the actual transplant positions for this batch' using errcode='P4525';
      end if;
      planned_home_grown := (batch->>'seedbedCount')::integer;
      if actual ? 'seedbedCount' then
        if jsonb_typeof(actual->'seedbedCount') is distinct from 'number' then
          raise exception 'Confirm the number of home-grown seedlings' using errcode='P4525';
        end if;
        home_grown := (actual->>'seedbedCount')::numeric;
      elsif planned_home_grown in (0,jsonb_array_length(batch->'positions')) then
        home_grown := case when planned_home_grown > 0 then jsonb_array_length(planted) else 0 end;
      else
        raise exception 'Confirm the number of home-grown seedlings' using errcode='P4525';
      end if;
      if home_grown<>trunc(home_grown) or home_grown not between 0 and jsonb_array_length(planted) then
        raise exception 'Check the number of home-grown seedlings' using errcode='P4525';
      end if;
      foreach field in array array['lost','discarded'] loop
        if jsonb_typeof(actual->field) is distinct from 'number' then
          raise exception 'Enter whole seedbed quantities' using errcode='P4502';
        end if;
        quantity := (actual->>field)::numeric;
        if quantity<>trunc(quantity) or quantity not between 0 and private.max_integer()
          or (planned_home_grown=0 and home_grown=0 and quantity<>0) then
          raise exception 'Enter whole seedbed quantities for seedbed stock' using errcode='P4502';
        end if;
      end loop;
      activity.activity_changes := jsonb_set(activity.activity_changes,'{0,completedPositions}',planted,true);
      recorded := private.record_activity(garden,activity,p_completed_date,done_notes,p_request_id);
      if home_grown>0 or (actual->>'lost')::numeric>0 or (actual->>'discarded')::numeric>0 then
        line := activity.seedbed_lines->0;
        insert into public.garden_seedbed_events(id,garden_id,activity_id,record_id,event_date,kind,notes,changes)
        values(p_request_id,garden.id,activity.id,recorded.id,p_completed_date,'transplant',done_notes,
          jsonb_build_array(jsonb_build_object('crop',line->'crop','sown',0,'transplanted',home_grown::integer,
            'lost',actual->'lost','discarded',actual->'discarded','area',line#>'{sources,0}')));
        perform private.check_seedbed_balance(garden.id);
      end if;
    else
      -- A sowing, or a transplant of whole seedbed lines.
      if jsonb_array_length(activity.seedbed_lines)<>jsonb_array_length(given) then
        raise exception 'Review the frozen seedbed lines' using errcode='P4502';
      end if;
      sowing := activity.activity_type='seedbed_sowing';
      for line,index_no in select value,(ordinality-1)::integer from jsonb_array_elements(activity.seedbed_lines) with ordinality loop
        actual := given->index_no;
        foreach field in array array['actual','lost','discarded'] loop
          if jsonb_typeof(actual->field) is distinct from 'number' then
            raise exception 'Enter whole seedbed quantities' using errcode='P4502';
          end if;
          quantity := (actual->>field)::numeric;
          if quantity<>trunc(quantity) or quantity not between 0 and private.max_integer() then
            raise exception 'Enter whole seedbed quantities' using errcode='P4502';
          end if;
        end loop;
        if sowing and ((actual->>'lost')::numeric<>0 or (actual->>'discarded')::numeric<>0) then
          raise exception 'Record losses or discards separately from sowing' using errcode='P4502';
        end if;
        confirmed_total := confirmed_total + (actual->>'actual')::numeric;
        seedbed_changes := seedbed_changes || jsonb_build_array(jsonb_build_object('crop',line->'crop',
          'sown',case when sowing then actual->'actual' else '0'::jsonb end,
          'transplanted',case when sowing then '0'::jsonb else actual->'actual' end,
          'lost',actual->'lost','discarded',actual->'discarded')
          || case when sowing then '{}'::jsonb else jsonb_build_object('area',line#>'{sources,0}') end);
      end loop;
      if confirmed_total = 0 then raise exception 'Enter a positive actual quantity' using errcode='P4502'; end if;
      if not sowing then
        recorded := private.record_activity(garden,activity,p_completed_date,done_notes,p_request_id);
      end if;
      insert into public.garden_seedbed_events(id,garden_id,activity_id,record_id,event_date,kind,notes,changes)
      values(p_request_id,garden.id,activity.id,recorded.id,p_completed_date,activity.activity_type,done_notes,seedbed_changes);
      perform private.check_seedbed_balance(garden.id);
    end if;

  else
    if activity.activity_changes is null then
      raise exception 'Open the matching activity completion form' using errcode = '22023';
    end if;
    recorded := private.record_activity(garden, activity, p_completed_date, done_notes, p_request_id);
  end if;

  update public.garden_activities set status = 'completed', completed_date = p_completed_date,
    completed_notes = done_notes, completion_record_id = recorded.id,
    completed_amendments = case when p_amendments is null then amendments else private.placed_amendments(p_amendments,
      coalesce(planned_snapshot, (private.latest_record(garden.id)).scene), bed_id) end,
    completed_transplant_positions = planted, completed_transplant_seedbed_count = home_grown::integer,
    version = version + 1, updated_at = now(),
    last_request_id = p_request_id, last_request_actor = (select auth.uid()), last_request_hash = hash
  where id = activity.id returning * into activity;
  perform private.add_work_photos(garden.id, activity.id, null, p_photo_paths);
  return private.completion_result(activity);
end;
$$;

-- Schedules one row of a draft review for the day it was done and completes it
-- at once. See private.schedule_activities for the row and
-- complete_garden_activity for `p_actual` and `p_photo_paths`.
create function public.record_garden_activity(
  p_garden_id uuid, p_draft_id uuid, p_version bigint, p_time_zone text, p_seen_record_id uuid, p_seen_record_version bigint,
  p_request_id uuid, p_activity jsonb, p_completed_date date, p_notes text, p_confirmed boolean, p_actual jsonb,
  p_photo_paths text[] default '{}'
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; receipt public.garden_activity_receipts; activity public.garden_activities;
  hash text; ids uuid[]; result jsonb;
begin
  garden := private.lock_garden(p_garden_id);
  if p_draft_id is null or p_request_id is null or p_time_zone is null or p_seen_record_version is null
    or p_confirmed is distinct from true or jsonb_typeof(p_activity) is distinct from 'object'
    or p_completed_date is null or not private.valid_notes(coalesce(p_notes, '')) then
    raise exception 'Review and confirm the completed activity' using errcode = '22023';
  end if;
  hash := private.request_hash(jsonb_build_array('record', p_draft_id, p_version, p_seen_record_id, p_seen_record_version,
    p_activity, p_completed_date, btrim(coalesce(p_notes, '')), p_actual, p_photo_paths));
  select * into receipt from public.garden_activity_receipts where garden_id = garden.id and request_id = p_request_id;
  if private.replayed(p_request_id, hash, receipt.request_id, receipt.actor_id, receipt.request_hash) then
    select * into strict activity from public.garden_activities where garden_id = garden.id and id = receipt.activity_ids[1];
    return private.completion_result(activity);
  end if;
  perform private.check_not_future(p_completed_date, p_time_zone);
  if private.draft_version_recorded(garden.id, p_draft_id, p_version) then
    raise exception 'This draft version has been recorded' using errcode = 'P4514';
  end if;

  -- The scheduling step gets a request id of its own, so that the completion
  -- below is the one request this activity remembers.
  ids := private.schedule_activities(garden, p_draft_id, p_version, private.today_in(p_time_zone), p_seen_record_id, p_seen_record_version,
    gen_random_uuid(), jsonb_build_array(jsonb_set(p_activity, '{plannedDate}', to_jsonb(p_completed_date))));
  select * into strict activity from public.garden_activities where id = ids[1];
  result := public.complete_garden_activity(garden.id, activity.id, activity.version, p_request_id,
    p_completed_date, p_time_zone, p_notes, p_confirmed, p_actual, p_photo_paths);
  insert into public.garden_activity_receipts(garden_id, request_id, actor_id, request_hash, activity_ids)
  values (garden.id, p_request_id, (select auth.uid()), hash, array[activity.id]);
  return result;
end;
$$;

-- What completing a transplant batch is told when it went as planned; null for other work.
create function private.planned_transplant(activity public.garden_activities) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_array(jsonb_build_object('positions', batch->'positions',
      'actual', jsonb_array_length(batch->'positions'), 'lost', 0, 'discarded', 0, 'seedbedCount', batch->'seedbedCount'))
    from (select activity.activity_changes#>'{0,transplantBatch}' as batch) planned where batch is not null
$$;

-- Records several activities of a draft as done on one day, all or none. An item
-- of `p_work` is a row as private.schedule_activities takes it, or
-- { activityId } for an activity already planned; they are completed in the
-- order given, which has to be the order they are done in. A transplant puts in
-- all the plants planned for it; other work with seedbed quantities is not
-- taken: complete_garden_activity asks for them. The item that is refused is
-- named in the error's detail by its place, such as `activity 2`. The
-- activities come back in the order given.
create function public.record_garden_activities(
  p_garden_id uuid, p_draft_id uuid, p_version bigint, p_time_zone text, p_seen_record_id uuid, p_seen_record_version bigint,
  p_request_id uuid, p_work jsonb, p_completed_date date, p_confirmed boolean
) returns setof public.garden_activities
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; receipt public.garden_activity_receipts; activity public.garden_activities;
  hash text; ids uuid[] := '{}'; item jsonb; new_id uuid; item_position bigint; refusal text;
begin
  garden := private.lock_garden(p_garden_id);
  if p_draft_id is null or p_request_id is null or p_time_zone is null or p_seen_record_version is null
    or p_confirmed is distinct from true or p_completed_date is null
    or jsonb_typeof(p_work) is distinct from 'array' or jsonb_array_length(p_work) = 0 then
    raise exception 'Review and confirm the completed activities' using errcode = '22023';
  end if;
  hash := private.request_hash(jsonb_build_array('record-several', p_draft_id, p_version, p_seen_record_id,
    p_seen_record_version, p_work, p_completed_date));
  select * into receipt from public.garden_activity_receipts where garden_id = garden.id and request_id = p_request_id;
  if private.replayed(p_request_id, hash, receipt.request_id, receipt.actor_id, receipt.request_hash) then
    ids := receipt.activity_ids;
  else
    perform private.check_not_future(p_completed_date, p_time_zone);
    if private.draft_version_recorded(garden.id, p_draft_id, p_version) then
      raise exception 'This draft version has been recorded' using errcode = 'P4514';
    end if;
    -- Asked here too, as a request may hold only activities already planned.
    perform private.seen_record(garden, p_seen_record_id, p_seen_record_version, private.today_in(p_time_zone));
    begin
      -- Every row is scheduled before the first is completed: the review was
      -- made against the garden as it is now.
      for item, item_position in select value, n from jsonb_array_elements(p_work) with ordinality a(value, n) loop
        if item ? 'activityId' then
          new_id := (item->>'activityId')::uuid;
          if not exists (select 1 from public.garden_activities a where a.id = new_id and a.garden_id = garden.id
            and a.source_draft_id = p_draft_id and a.status = 'planned') then
            raise exception 'Activity changed; review again' using errcode = '40001';
          end if;
        else
          new_id := (private.schedule_activities(garden, p_draft_id, p_version, private.today_in(p_time_zone),
            p_seen_record_id, p_seen_record_version, gen_random_uuid(),
            jsonb_build_array(jsonb_set(item, '{plannedDate}', to_jsonb(p_completed_date)))))[1];
        end if;
        ids := array_append(ids, new_id);
      end loop;
      for new_id, item_position in select value, n from unnest(ids) with ordinality a(value, n) loop
        select * into strict activity from public.garden_activities a where a.id = new_id;
        perform public.complete_garden_activity(garden.id, activity.id, activity.version, gen_random_uuid(),
          p_completed_date, p_time_zone, '', true, private.planned_transplant(activity));
      end loop;
    exception when others then
      get stacked diagnostics refusal = message_text;
      raise exception '%', refusal using errcode = sqlstate, detail = format('activity %s', item_position);
    end;
    insert into public.garden_activity_receipts(garden_id, request_id, actor_id, request_hash, activity_ids)
    values (garden.id, p_request_id, (select auth.uid()), hash, ids);
  end if;
  return query select a.* from unnest(ids) with ordinality given(id, n)
    join public.garden_activities a on a.id = given.id order by given.n;
end;
$$;

-- The changes a completed activity made in the garden, as they were applied: the plants
-- really transplanted, and the layer a green manure cut left. `recorded` is its record.
create function private.made_changes(activity public.garden_activities, recorded public.garden_records) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  area jsonb; layers jsonb;
begin
  if activity.completed_transplant_positions is not null then
    return jsonb_set(activity.activity_changes, '{0,completedPositions}', activity.completed_transplant_positions, true);
  elsif activity.green_manure_cut is null then
    return coalesce(activity.activity_changes, '[]');
  end if;
  select value into area from jsonb_array_elements(private.bed_areas(private.scene_bed(recorded.scene, activity.bed_id)))
    where value->>'id' = activity.area_id;
  select coalesce(jsonb_agg(value order by n), '[]') into layers
    from jsonb_array_elements(area->'mulch') with ordinality a(value, n) where value->>'id' <> activity.id::text;
  return private.single_change('crop', activity.bed_id, activity.area_id,
      (select sowing.activity_changes#>'{0,after}' from public.garden_activities sowing
        where sowing.id = activity.green_manure_sowing_id), null)
    || private.single_change('mulch', activity.bed_id, activity.area_id, layers, area->'mulch');
end;
$$;

-- Refuses to undo work that later work depends on, naming that work, with the numbers of its
-- areas, and its day.
create function private.refuse_undo(p_title text, p_area_numbers text, p_day date) returns void
language plpgsql immutable set search_path = '' as $$
begin
  raise exception 'Later work depends on this one' using errcode = 'P4527',
    detail = jsonb_strip_nulls(jsonb_build_object('title', p_title, 'areaNumbers', p_area_numbers, 'date', p_day))::text;
end;
$$;

-- The garden as it was just before a record.
create function private.scene_before(garden public.gardens, recorded public.garden_records) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce((select r.scene from public.garden_records r where r.garden_id = garden.id and r.deleted_at is null
      and (r.record_date, r.record_order) < (recorded.record_date, recorded.record_order)
      order by r.record_date desc, r.record_order desc limit 1), private.empty_scene(garden))
$$;

-- Takes a completed activity back, as if it had not been done: its record is deleted,
-- with a recovery copy, its changes leave every later record, its seedlings the
-- seedbed's history, and its photos go. It is refused (P4527) when later work depends
-- on it. The activity itself is then to do again: work its draft proposes from the
-- garden is deleted, so the draft proposes it again, and any other goes back to
-- planned, on the day it was planned for. Seedlings lost or discarded were never
-- planned: their entry is deleted. Undoing an activity that is gone succeeds quietly.
create function public.undo_garden_activity(
  p_garden_id uuid, p_activity_id uuid, p_expected_version bigint, p_request_id uuid
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; activity public.garden_activities; recorded public.garden_records;
  later public.garden_records; dependent public.garden_activities;
  was jsonb; changes jsonb; without jsonb; hash text; held boolean; garden_was jsonb;
begin
  garden := private.lock_garden(p_garden_id);
  if p_activity_id is null or p_expected_version is null or p_request_id is null then
    raise exception 'Choose a completed activity' using errcode = '22023';
  end if;
  garden_was := private.recorded_scene(garden);
  select * into activity from public.garden_activities where garden_id = garden.id and id = p_activity_id for update;
  if not found then return; end if;
  hash := private.request_hash(jsonb_build_array('undo', p_expected_version));
  if private.replayed(p_request_id, hash, activity.last_request_id, activity.last_request_actor,
    activity.last_request_hash) then return; end if;
  if activity.version <> p_expected_version or activity.status <> 'completed' then
    raise exception 'Activity changed; review again' using errcode = '40001';
  end if;
  select * into dependent from public.garden_activities cut
    where cut.green_manure_sowing_id = activity.id and cut.status = 'completed';
  if found then perform private.refuse_undo(dependent.title, dependent.area_numbers, dependent.completed_date); end if;

  select * into recorded from public.garden_records where id = activity.completion_record_id for update;
  if found then
    was := private.scene_before(garden, recorded);
    changes := private.made_changes(activity, recorded);
    -- When its record was deleted on its own, some later ones may never have held the work.
    held := recorded.deleted_at is null;
    for later in select * from public.garden_records r where r.garden_id = garden.id and r.deleted_at is null
      and (r.record_date, r.record_order) > (recorded.record_date, recorded.record_order)
      order by r.record_date, r.record_order loop
      begin
        without := private.without_changes(later.scene, changes, was);
      exception when sqlstate 'P4510' or sqlstate 'P4511' then
        if not held and private.changes_fit(later.scene, changes) then continue; end if;
        perform private.refuse_undo(later.title, later.area_numbers, later.record_date);
      end;
      held := true;
      update public.garden_records r set scene = without, version = r.version + 1, updated_at = now()
      where r.id = later.id;
    end loop;
    if recorded.deleted_at is null then
      insert into public.garden_record_revisions(record_id, version, previous_record, corrected_by, action)
      values (recorded.id, recorded.version, to_jsonb(recorded), (select auth.uid()), 'deletion');
      update public.garden_records set deleted_at = now(), version = version + 1, updated_at = now()
      where id = recorded.id;
    end if;
    -- The other open drafts go back with the garden (see the later_drafts migration).
    perform private.follow_recorded(garden, garden_was, activity.source_draft_id);
  end if;

  delete from public.garden_seedbed_events where activity_id = activity.id;
  begin
    perform private.check_seedbed_balance(garden.id);
  exception when sqlstate 'P4501' then
    -- The seedlings of this sowing were used: the first work that took some comes first.
    select a.* into dependent from public.garden_seedbed_events e join public.garden_activities a on a.id = e.activity_id
      where e.garden_id = garden.id and e.deleted_at is null and e.kind <> 'seedbed_sowing'
        and e.event_date >= activity.completed_date and exists (
          select 1 from jsonb_array_elements(e.changes) used, jsonb_array_elements(activity.seedbed_lines) line
          where private.seedbed_crop_key(used->'crop') = private.seedbed_crop_key(line->'crop'))
      order by e.event_date, e.event_order limit 1;
    perform private.refuse_undo(dependent.title, dependent.area_numbers, dependent.completed_date);
  end;

  if activity.activity_type in ('seedbed_loss', 'seedbed_discard')
    or (activity.source_draft_id is not null and activity.activity_changes <> '[]'
      and activity.activity_type <> 'seedbed_sowing' and activity.green_manure_cut is null
      and not exists (select 1 from public.garden_activities cut where cut.green_manure_sowing_id = activity.id
        and cut.status = 'planned')) then
    delete from public.garden_activities where id = activity.id;
    return;
  end if;
  delete from public.garden_work_photos where activity_id = activity.id;
  update public.garden_activities set status = 'planned', completed_date = null, completed_notes = null,
    completion_record_id = null, completed_amendments = '[]', completed_transplant_positions = null,
    completed_transplant_seedbed_count = null, version = version + 1, updated_at = now(),
    last_request_id = p_request_id, last_request_actor = (select auth.uid()), last_request_hash = hash
  where id = activity.id;
end;
$$;

-- A completed planting as the transplant of `p_positions`, bought as seedlings: what it is
-- once some of its plants turn out to have gone in later. Work with one crop in rows, without
-- seedlings of the seedbed, is taken. Raises P4525 when the positions are not some of those planted.
create function private.planted_in_part(activity public.garden_activities, p_positions jsonb)
returns public.garden_activities
language plpgsql immutable set search_path = '' as $$
declare
  change jsonb := activity.activity_changes->0;
  crop jsonb := private.position_crop(nullif(change->'after', 'null'));
  planted jsonb := activity.completed_transplant_positions;
  crop_keys text[]; plant jsonb; size integer;
begin
  select array_agg(distinct p.crop_key), coalesce(planted, jsonb_agg(p.position_id)) into crop_keys, planted
    from private.transplant_positions(crop || (change#>'{bounds,area}')) p;
  if activity.activity_type not in ('planting', 'transplant') or crop->>'kind' is distinct from 'rows'
    or cardinality(crop_keys) is distinct from 1 or activity.completed_transplant_seedbed_count > 0 then
    raise exception 'Choose a planting of one crop in rows' using errcode = '22023';
  end if;
  size := case when jsonb_typeof(p_positions) = 'array' then jsonb_array_length(p_positions) else 0 end;
  if size = 0 or not planted @> p_positions
    or (select count(distinct value) from jsonb_array_elements(p_positions)) <> size then
    raise exception 'Choose the positions you actually transplanted' using errcode = 'P4525';
  end if;
  select component->'crop' into plant from jsonb_array_elements(private.pattern_components(crop)) component limit 1;
  activity.activity_type := 'transplant';
  activity.seedbed_lines := jsonb_build_array(jsonb_build_object('planned', size, 'buffer', 0,
    'crop', jsonb_strip_nulls(jsonb_build_object('id', plant->'id', 'name', plant->'name',
      'typeVersion', plant->'typeVersion', 'cultivarId', plant->'cultivarId', 'cultivarName', plant->'cultivarName',
      'cultivarVersion', plant->'cultivarVersion')),
    'sources', jsonb_build_array(jsonb_build_object('bedId', activity.bed_id, 'bedName', activity.bed_name,
      'areaId', activity.area_id, 'areaNumber', activity.area_number, 'count', size))));
  activity.activity_changes := jsonb_build_array(change || jsonb_build_object('facet', 'transplant-positions',
    'after', crop, 'cropKey', crop_keys[1], 'transplantBatch', jsonb_build_object('cropKey', crop_keys[1],
      'source', 'external', 'positions', p_positions, 'seedbedCount', 0)));
  activity.completed_transplant_positions := p_positions;
  activity.completed_transplant_seedbed_count := 0;
  return activity;
end;
$$;

-- Says that a completed planting put in only `p_positions`, the first turn of its area: the
-- activity stays done on its day, with its photos and notes, and its other plants leave its
-- record and every later one, so its draft proposes them again. `p_title` and `p_work_items`
-- are its words as a turn. The record keeps a recovery copy. It is refused (P4527) when later
-- work depends on the plants. The other open drafts follow the garden, which no longer has
-- those plants. A retry answers the activity again.
create function public.split_garden_planting(
  p_garden_id uuid, p_activity_id uuid, p_expected_version bigint, p_request_id uuid, p_positions jsonb, p_title text,
  p_work_items jsonb
) returns public.garden_activities
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; activity public.garden_activities; divided public.garden_activities;
  recorded public.garden_records; later public.garden_records;
  was jsonb; whole jsonb; part jsonb; divided_scene jsonb; hash text; garden_was jsonb;
begin
  garden := private.lock_garden(p_garden_id);
  garden_was := private.recorded_scene(garden);
  if p_activity_id is null or p_expected_version is null or p_request_id is null
    or not private.valid_title(coalesce(p_title, '')) or not private.valid_work_items(coalesce(p_work_items, 'null')) then
    raise exception 'Choose a completed planting' using errcode = '22023';
  end if;
  select * into activity from public.garden_activities where garden_id = garden.id and id = p_activity_id for update;
  if not found then raise exception 'Activity unavailable' using errcode = 'P0002'; end if;
  hash := private.request_hash(jsonb_build_array('split', p_expected_version, p_positions, p_title, p_work_items));
  if private.replayed(p_request_id, hash, activity.last_request_id, activity.last_request_actor,
    activity.last_request_hash) then return activity; end if;
  select * into recorded from public.garden_records
    where id = activity.completion_record_id and deleted_at is null for update;
  if not found or activity.version <> p_expected_version or activity.status <> 'completed' then
    raise exception 'Activity changed; review again' using errcode = '40001';
  end if;

  divided := private.planted_in_part(activity, p_positions);
  whole := private.made_changes(activity, recorded);
  part := private.made_changes(divided, recorded);
  was := private.scene_before(garden, recorded);
  insert into public.garden_record_revisions(record_id, version, previous_record, corrected_by)
  values (recorded.id, recorded.version, to_jsonb(recorded), (select auth.uid()));
  for later in select * from public.garden_records r where r.garden_id = garden.id and r.deleted_at is null
    and (r.record_date, r.record_order) >= (recorded.record_date, recorded.record_order)
    order by r.record_date, r.record_order loop
    begin
      divided_scene := private.apply_changes(private.without_changes(later.scene, whole, was), part);
    exception when sqlstate 'P4510' or sqlstate 'P4511' then
      perform private.refuse_undo(later.title, later.area_numbers, later.record_date);
    end;
    update public.garden_records r set scene = divided_scene, version = r.version + 1, updated_at = now(),
      title = case when r.id = recorded.id then btrim(p_title) else r.title end
    where r.id = later.id;
  end loop;

  update public.garden_activities set activity_type = divided.activity_type, title = btrim(p_title),
    work_items = p_work_items, seedbed_lines = divided.seedbed_lines, activity_changes = divided.activity_changes,
    completed_transplant_positions = divided.completed_transplant_positions,
    completed_transplant_seedbed_count = divided.completed_transplant_seedbed_count,
    version = version + 1, updated_at = now(),
    last_request_id = p_request_id, last_request_actor = (select auth.uid()), last_request_hash = hash
  where id = activity.id returning * into activity;
  perform private.follow_recorded(garden, garden_was, activity.source_draft_id);
  return activity;
end;
$$;

grant execute on function
  public.undo_garden_activity(uuid, uuid, bigint, uuid),
  public.split_garden_planting(uuid, uuid, bigint, uuid, jsonb, text, jsonb),
  public.complete_garden_activity(uuid, uuid, bigint, uuid, date, text, text, boolean, jsonb, text[], jsonb),
  public.record_garden_activity(uuid, uuid, bigint, text, uuid, bigint, uuid, jsonb, date, text, boolean, jsonb, text[]),
  public.record_garden_activities(uuid, uuid, bigint, text, uuid, bigint, uuid, jsonb, date, boolean)
to authenticated;
