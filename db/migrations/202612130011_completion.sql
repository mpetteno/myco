-- Completion: marking an activity as done.
--
-- Completing an activity applies its frozen changes to the garden as last
-- recorded and writes the result as a new record. Seedbed activities also move
-- seedling stock, and ground work stores the amount of product used.
-- An activity can also be recorded as done straight from a draft, without
-- having been scheduled first.
begin;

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
  return private.change('crop',activity.bed_id,activity.area_id,sowing_change->'after',null,bounds)
    || private.change('mulch',activity.bed_id,activity.area_id,layers,
      layers || jsonb_build_array(jsonb_build_object('id',activity.id,'material',activity.green_manure_cut->'material')),bounds);
end;
$$;

-- Writes the record of a completed activity, or returns null when the activity
-- changes nothing in the garden. Work is recorded in order: nothing can be
-- completed before the date of the latest record.
create function private.record_activity(
  garden public.gardens, activity public.garden_activities, p_completed_date date, p_notes text, p_request_id uuid
) returns public.garden_records
language plpgsql set search_path = '' as $$
declare
  latest public.garden_records; result public.garden_records; scene jsonb; changes jsonb := activity.activity_changes;
begin
  if changes = '[]'::jsonb and activity.green_manure_cut is null then return null; end if;
  latest := private.latest_record(garden.id);
  if latest.record_date > p_completed_date then
    raise exception 'A newer layout is already recorded' using errcode = 'P4512';
  end if;
  scene := coalesce(latest.scene, private.empty_scene(garden));
  if activity.green_manure_cut is not null then
    changes := private.green_manure_cut_changes(activity, scene, p_completed_date);
  end if;
  insert into public.garden_records(id, garden_id, record_date, title, notes, scene, actor_id, kind, bed_id,
    planned_date, last_request_id, source_draft_id, source_draft_version)
  values (gen_random_uuid(), garden.id, p_completed_date, activity.title, p_notes,
    private.apply_changes(scene, changes), (select auth.uid()),
    case when activity.bed_id is null then 'layout' else 'bed' end, activity.bed_id,
    activity.planned_date, p_request_id, activity.source_draft_id, activity.source_draft_version)
  returning * into result;
  return result;
end;
$$;

-- Completes a planned activity. `p_actual` depends on the activity:
--   seedbed sowing     [{ actual, lost: 0, discarded: 0 }], one per line of the seedbed plan
--   transplant         [{ actual, lost, discarded }], one per line
--   transplant batch   [{ positions, actual, lost, discarded, seedbedCount? }]
--   product            the amount applied, as a number
--   anything else      nothing
create function public.complete_garden_activity(
  p_garden_id uuid, p_activity_id uuid, p_expected_version bigint, p_request_id uuid, p_completed_date date,
  p_notes text, p_confirmed boolean, p_actual jsonb default null
) returns public.garden_activities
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
  -- Ground work.
  amount numeric; scene jsonb; bed jsonb; area jsonb;
begin
  garden := private.lock_garden(p_garden_id);
  if p_activity_id is null or p_request_id is null or p_expected_version is null or p_completed_date is null
    or p_completed_date not between date '0001-01-01' and date '9999-12-31'
    or length(coalesce(p_notes, '')) > 2000 or p_confirmed is distinct from true then
    raise exception 'Review and confirm the completed work' using errcode = '22023';
  end if;
  select * into activity from public.garden_activities where garden_id = garden.id and id = p_activity_id for update;
  if not found then raise exception 'Activity unavailable' using errcode = 'P0002'; end if;
  hash := private.request_hash(jsonb_build_array('complete', p_completed_date, done_notes, given));
  if activity.last_request_id = p_request_id and activity.last_request_actor = (select auth.uid()) then
    if activity.last_request_hash = hash and activity.status = 'completed' then return activity; end if;
    raise exception 'Request already used' using errcode = '22023';
  end if;
  if activity.version <> p_expected_version or activity.status <> 'planned' then
    raise exception 'Activity changed; review again' using errcode = '40001';
  end if;

  if activity.seedbed_plan is not null then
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
      planned_home_grown := coalesce((batch->>'seedbedCount')::integer,
        case when batch->>'source'='seedbed' then jsonb_array_length(batch->'positions') else 0 end);
      if actual ? 'seedbedCount' then
        if jsonb_typeof(actual->'seedbedCount') is distinct from 'number' then
          raise exception 'Confirm the number of home-grown seedlings' using errcode='P4525';
        end if;
        home_grown := (actual->>'seedbedCount')::numeric;
      elsif not (batch ? 'seedbedCount') or planned_home_grown in (0,jsonb_array_length(batch->'positions')) then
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
        if quantity<>trunc(quantity) or quantity not between 0 and 2147483647
          or (planned_home_grown=0 and home_grown=0 and quantity<>0) then
          raise exception 'Enter whole seedbed quantities for seedbed stock' using errcode='P4502';
        end if;
      end loop;
      activity.activity_changes := jsonb_set(activity.activity_changes,'{0,completedPositions}',planted,true);
      recorded := private.record_activity(garden,activity,p_completed_date,done_notes,p_request_id);
      if home_grown>0 or (actual->>'lost')::numeric>0 or (actual->>'discarded')::numeric>0 then
        line := activity.seedbed_plan->0;
        insert into public.garden_seedbed_events(id,garden_id,activity_id,record_id,event_date,kind,notes,changes)
        values(p_request_id,garden.id,activity.id,recorded.id,p_completed_date,'transplant',done_notes,
          jsonb_build_array(jsonb_build_object('plant',line->'plant','sown',0,'transplanted',home_grown::integer,
            'lost',actual->'lost','discarded',actual->'discarded','area',line#>'{sources,0}')));
        perform private.check_seedbed_balance(garden.id);
      end if;
    else
      -- A sowing, or a transplant of whole lines of the seedbed plan.
      if jsonb_array_length(activity.seedbed_plan)<>jsonb_array_length(given) then
        raise exception 'Review the frozen seedbed plan' using errcode='P4502';
      end if;
      sowing := activity.activity_type='seedbed_sowing';
      for line,index_no in select value,(ordinality-1)::integer from jsonb_array_elements(activity.seedbed_plan) with ordinality loop
        actual := given->index_no;
        foreach field in array array['actual','lost','discarded'] loop
          if jsonb_typeof(actual->field) is distinct from 'number' then
            raise exception 'Enter whole seedbed quantities' using errcode='P4502';
          end if;
          quantity := (actual->>field)::numeric;
          if quantity<>trunc(quantity) or quantity not between 0 and 2147483647 then
            raise exception 'Enter whole seedbed quantities' using errcode='P4502';
          end if;
        end loop;
        if sowing and ((actual->>'lost')::numeric<>0 or (actual->>'discarded')::numeric<>0) then
          raise exception 'Record losses or discards separately from sowing' using errcode='P4502';
        end if;
        confirmed_total := confirmed_total + (actual->>'actual')::numeric;
        seedbed_changes := seedbed_changes || jsonb_build_array(jsonb_build_object('plant',line->'plant',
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

  elsif activity.ground_work is not null then
    if given is not null and jsonb_typeof(given) <> 'number' then
      raise exception 'Check the amount applied' using errcode = '22023';
    end if;
    amount := (given #>> '{}')::numeric;
    recorded := private.record_activity(garden, activity, p_completed_date, done_notes, p_request_id);
    if activity.ground_work ? 'product' then
      if amount is null or amount <= 0 or amount > 9007199254740991 then
        raise exception 'Check the amount applied' using errcode = '22023';
      end if;
      -- The product was dosed for a footprint; it must still be there.
      scene := coalesce(recorded.scene, (private.latest_record(garden.id, p_completed_date)).scene);
      bed := private.scene_bed(scene, activity.bed_id);
      select value into area from jsonb_array_elements(private.bed_areas(bed)) where value->>'id' = activity.area_id;
      if area is null or private.ground_footprint(bed, area) is distinct from activity.ground_work->'bounds' then
        raise exception 'Record the scheduled footprint or replan the application' using errcode = 'P4521';
      end if;
    elsif amount is not null then
      raise exception 'Preparation has no product amount' using errcode = '22023';
    end if;

  else
    if activity.activity_changes is null then
      raise exception 'Open the matching activity completion form' using errcode = '22023';
    end if;
    recorded := private.record_activity(garden, activity, p_completed_date, done_notes, p_request_id);
  end if;

  update public.garden_activities set status = 'completed', completed_date = p_completed_date,
    completed_notes = done_notes, completion_record_id = recorded.id, actual_product_amount = amount,
    completed_transplant_positions = planted, completed_transplant_seedbed_count = home_grown::integer,
    version = version + 1, updated_at = clock_timestamp(),
    last_request_id = p_request_id, last_request_actor = (select auth.uid()), last_request_hash = hash
  where id = activity.id returning * into activity;
  return activity;
end;
$$;

-- Schedules one row of a draft review for the day it was done and completes it
-- at once. See private.schedule_activities for the row and
-- complete_garden_activity for `p_actual`.
create function public.record_garden_activity(
  p_garden_id uuid, p_draft_id uuid, p_version bigint, p_today date, p_base_id uuid, p_base_version bigint,
  p_request_id uuid, p_row jsonb, p_completed_date date, p_notes text, p_confirmed boolean, p_actual jsonb,
  p_time_zone text default 'UTC'
) returns public.garden_activities
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; receipt public.garden_activity_receipts; activity public.garden_activities;
  hash text; ids uuid[];
begin
  garden := private.lock_garden(p_garden_id);
  if p_draft_id is null or p_request_id is null or p_today is null or p_base_version is null
    or p_confirmed is distinct from true or jsonb_typeof(p_row) is distinct from 'object'
    or p_completed_date is null or length(coalesce(p_notes, '')) > 2000 then
    raise exception 'Review and confirm the completed activity' using errcode = '22023';
  end if;
  hash := private.request_hash(jsonb_build_array('record', p_draft_id, p_version, p_today, p_base_id, p_base_version,
    p_row, p_completed_date, btrim(coalesce(p_notes, '')), p_actual));
  select * into receipt from public.garden_activity_receipts where garden_id = garden.id and request_id = p_request_id;
  if found then
    if receipt.actor_id is distinct from (select auth.uid()) or receipt.request_hash <> hash then
      raise exception 'Request already used' using errcode = '22023';
    end if;
    select * into strict activity from public.garden_activities where garden_id = garden.id and id = receipt.activity_ids[1];
    return activity;
  end if;
  if p_completed_date > (now() at time zone coalesce(p_time_zone, 'UTC'))::date then
    raise exception 'Choose today or an earlier date to record this activity' using errcode = 'P4522';
  end if;
  if private.draft_version_recorded(garden.id, p_draft_id, p_version) then
    raise exception 'This draft version has been recorded' using errcode = 'P4514';
  end if;

  -- The scheduling step gets a request id of its own, so that the completion
  -- below is the one request this activity remembers.
  ids := private.schedule_activities(garden, p_draft_id, p_version, p_today, p_base_id, p_base_version,
    gen_random_uuid(), jsonb_build_array(jsonb_set(p_row, '{plannedDate}', to_jsonb(p_completed_date))));
  select * into strict activity from public.garden_activities where id = ids[1];
  activity := public.complete_garden_activity(garden.id, activity.id, activity.version, p_request_id,
    p_completed_date, p_notes, p_confirmed, p_actual);
  insert into public.garden_activity_receipts(garden_id, request_id, actor_id, request_hash, activity_ids)
  values (garden.id, p_request_id, (select auth.uid()), hash, array[activity.id]);
  return activity;
end;
$$;

grant execute on function
  public.complete_garden_activity(uuid, uuid, bigint, uuid, date, text, boolean, jsonb),
  public.record_garden_activity(uuid, uuid, bigint, date, uuid, bigint, uuid, jsonb, date, text, boolean, jsonb, text)
to authenticated;

commit;
