begin;

-- Keep composters separate from planting beds while validating their reserved
-- square footprints with the same boundary, grid and overlap rules.
create function public.myco_valid_composters(w bigint, l bigint, beds jsonb, bins jsonb)
returns boolean language plpgsql immutable set search_path='' as $$
declare
  bin jsonb;
  footprints jsonb := '[]';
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
    footprints := footprints || jsonb_build_array(jsonb_build_object(
      'id',bin->'id','name',bin->'name','xCm',bin->'xCm','yCm',bin->'yCm','widthCm',size_cm,'lengthCm',size_cm));
  end loop;
  return footprints='[]' or public.myco_valid_garden_layout(w,l,beds || footprints);
end;
$$;
revoke all on function public.myco_valid_composters(bigint,bigint,jsonb,jsonb) from public,anon,authenticated;

create or replace function public.myco_valid_history_document(body jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare field text; value numeric; w bigint; l bigint;
begin
  if jsonb_typeof(body) is distinct from 'object' or jsonb_typeof(body->'name') is distinct from 'string'
    or length(btrim(body->>'name')) not between 1 and 100 or jsonb_typeof(body->'dimensions') is distinct from 'object' then return false; end if;
  foreach field in array array['widthCm','lengthCm'] loop
    if jsonb_typeof(body->'dimensions'->field) is distinct from 'number' then return false; end if;
    value:=(body->'dimensions'->>field)::numeric;
    if value<5 or value>9007199254740991 or mod(value,5)<>0 then return false; end if;
  end loop;
  w:=(body#>>'{dimensions,widthCm}')::bigint; l:=(body#>>'{dimensions,lengthCm}')::bigint;
  return public.myco_valid_garden_layout(w,l,body->'beds') and public.myco_valid_planting_plans(body->'beds')
    and public.myco_valid_mulch_plans(body->'beds')
    and public.myco_valid_composters(w,l,body->'beds',body->'composters');
exception when others then return false;
end;
$$;

create or replace function public.save_garden_history_event(
  p_garden_id uuid,p_event_id uuid,p_event_version bigint,p_request_id uuid,
  p_event_date date,p_title text,p_notes text,p_document jsonb,p_kind text,p_bed_id text
)
returns public.garden_layout_events language plpgsql security definer set search_path = '' as $$
declare garden public.gardens; existing public.garden_layout_events; result public.garden_layout_events; previous jsonb; scene jsonb;
begin
  garden:=public.myco_activity_garden(p_garden_id);
  if p_event_id is null or p_request_id is null or p_event_date is null
    or p_event_date not between date '0001-01-01' and date '9999-12-31'
    or p_title is null or length(btrim(p_title)) not between 1 and 120 or length(coalesce(p_notes,''))>2000
    or not public.myco_valid_history_document(p_document)
    or p_kind is null or p_kind not in ('layout','bed','planting','mulch')
    or (p_kind='layout' and p_bed_id is not null)
    or (p_kind<>'layout' and (p_bed_id is null or length(btrim(p_bed_id)) not between 1 and 128
      or not exists(select 1 from jsonb_array_elements(p_document->'beds') item where item->>'id'=p_bed_id))) then
    raise exception 'Check the historical document, scope and event details' using errcode='22023';
  end if;
  select * into existing from public.garden_layout_events where id=p_event_id for update;
  if found then
    if existing.garden_id<>garden.id then raise exception 'Event is unavailable' using errcode='42501'; end if;
    if existing.deleted_at is not null then raise exception 'History entry is unavailable' using errcode='P0002'; end if;
    if existing.last_request_id=p_request_id then
      if existing.event_date=p_event_date and existing.title=btrim(p_title) and existing.notes=btrim(coalesce(p_notes,''))
        and existing.snapshot=p_document and existing.event_kind=p_kind and existing.bed_id is not distinct from p_bed_id then return existing; end if;
      raise exception 'This request was already used' using errcode='22023';
    end if;
    if p_event_version is null or existing.version<>p_event_version then raise exception 'History record changed' using errcode='40001'; end if;
    if existing.event_kind<>p_kind or existing.bed_id is distinct from p_bed_id then
      raise exception 'Keep the original event scope' using errcode='22023';
    end if;
    if p_kind<>'layout' and (
      p_document->'name' is distinct from existing.display_snapshot->'name'
      or p_document->'dimensions' is distinct from existing.display_snapshot->'dimensions'
      or coalesce(p_document->'composters','[]') is distinct from coalesce(existing.display_snapshot->'composters','[]')
      or (select coalesce(jsonb_agg(item order by item->>'id'),'[]'::jsonb) from jsonb_array_elements(p_document->'beds') item where item->>'id'<>p_bed_id)
        is distinct from (select coalesce(jsonb_agg(item order by item->>'id'),'[]'::jsonb) from jsonb_array_elements(existing.display_snapshot->'beds') item where item->>'id'<>p_bed_id)
    ) then raise exception 'A bed record can change only its own bed' using errcode='22023'; end if;
    insert into public.garden_layout_event_revisions(event_id,garden_id,version,previous_record,corrected_by)
    values(existing.id,garden.id,existing.version,to_jsonb(existing),(select auth.uid()));
    update public.garden_layout_events set event_date=p_event_date,title=btrim(p_title),notes=btrim(coalesce(p_notes,'')),
      snapshot=p_document,display_snapshot=p_document,version=version+1,updated_at=clock_timestamp(),updated_by=(select auth.uid()),last_request_id=p_request_id
    where id=existing.id returning * into result;
    if existing.activity_id is not null then
      update public.bed_activities set title=result.title,completed_date=result.event_date,completed_notes=result.notes,
        version=version+1,updated_at=clock_timestamp() where id=existing.activity_id and status='completed';
    end if;
  else
    if p_event_version is not null then raise exception 'History record is unavailable' using errcode='P0002'; end if;
    if p_kind not in ('layout','bed') then raise exception 'Choose garden or bed scope for a new record' using errcode='22023'; end if;
    scene:=p_document;
    if p_kind='bed' then
      select e.display_snapshot into previous from public.garden_layout_events e
      where e.deleted_at is null and e.garden_id=garden.id and e.event_date<=p_event_date
      order by e.event_date desc,e.event_order desc limit 1;
      scene:=public.myco_history_scene(previous,p_document,p_kind,p_bed_id);
      if not public.myco_valid_history_document(scene) then
        raise exception 'Bed conflicts with the recorded garden on this date' using errcode='23514';
      end if;
    end if;
    insert into public.garden_layout_events(id,garden_id,event_date,title,notes,source_version,snapshot,display_snapshot,
      actor_id,event_kind,bed_id,last_request_id)
    values(p_event_id,garden.id,p_event_date,btrim(p_title),btrim(coalesce(p_notes,'')),garden.version,p_document,scene,
      (select auth.uid()),p_kind,p_bed_id,p_request_id) returning * into result;
  end if;
  return result;
end;
$$;

create or replace function public.myco_draft_activity_changes(base jsonb, target jsonb, activity text, scope_bed text, scope_area text)
returns jsonb language plpgsql immutable set search_path='' as $$
declare
  changes jsonb := '[]';
  bed_id text; area_id text;
  old_bed jsonb; new_bed jsonb; old_areas jsonb; new_areas jsonb;
  old_area jsonb; new_area jsonb; old_value jsonb; new_value jsonb; clear_crop boolean;
  plan_keys text[] := array['areaPlan','plantingPlan','mulchPlan'];
begin
  if activity not in ('layout','planting','mulch','transplant') then return changes; end if;
  if activity='layout' and scope_bed is null and base->'dimensions' is distinct from target->'dimensions' then
    changes := changes || public.myco_activity_change('garden',null,null,base->'dimensions',target->'dimensions');
  end if;
  if activity='layout' and scope_bed is null
    and coalesce(base->'composters','[]') is distinct from coalesce(target->'composters','[]') then
    changes := changes || public.myco_activity_change('composters',null,null,
      coalesce(base->'composters','[]'),coalesce(target->'composters','[]'));
  end if;
  for bed_id in
    select id from (select value->>'id' as id from jsonb_array_elements(base->'beds')
      union select value->>'id' from jsonb_array_elements(target->'beds')) beds
    where scope_bed is null or id=scope_bed order by id
  loop
    old_bed := public.myco_activity_bed(base,bed_id);
    new_bed := public.myco_activity_bed(target,bed_id);
    if activity='layout' and scope_area is null and (old_bed-plan_keys) is distinct from (new_bed-plan_keys) then
      changes := changes || public.myco_activity_change('bed',bed_id,null,
        case when new_bed is null then old_bed else old_bed-plan_keys end,new_bed-plan_keys);
    end if;
    if new_bed is null then continue; end if;
    old_areas := public.myco_activity_areas(old_bed);
    new_areas := public.myco_activity_areas(new_bed);
    for area_id in
      select id from (select value->>'id' as id from jsonb_array_elements(old_areas)
        union select value->>'id' from jsonb_array_elements(new_areas)) areas
      where scope_area is null or id=scope_area order by id
    loop
      select value into old_area from jsonb_array_elements(old_areas) where value->>'id'=area_id;
      select value into new_area from jsonb_array_elements(new_areas) where value->>'id'=area_id;
      clear_crop := coalesce(old_area->>'kind'='rows' and new_area is not null
        and (old_area->'widthCm',old_area->'lengthCm') is distinct from (new_area->'widthCm',new_area->'lengthCm')
        and public.myco_pattern_row_candidates(old_area || public.myco_activity_bounds(new_area)) <= 0,false);
      if activity='layout' then
        old_value := case when new_area is null or clear_crop then old_area else public.myco_activity_bounds(old_area) end;
        new_value := public.myco_activity_bounds(new_area);
        if old_value is distinct from new_value then
          changes := changes || public.myco_activity_change(case when clear_crop then 'prepare-area' else 'area' end,bed_id,area_id,old_value,new_value);
        end if;
      elsif new_area is not null then
        if activity='mulch' then
          old_value := coalesce(old_area->'mulch','[]'); new_value := coalesce(new_area->'mulch','[]');
        else
          old_value := case when not clear_crop then public.myco_activity_crop(old_area) end; new_value := public.myco_activity_crop(new_area);
        end if;
        if old_value is distinct from new_value or activity='transplant' then
          changes := changes || public.myco_activity_change(
            case when activity='mulch' then 'mulch' else 'crop' end,bed_id,area_id,old_value,new_value,
            jsonb_build_object('area',public.myco_activity_bounds(new_area),'bed',public.myco_activity_bounds(new_bed)));
        end if;
      end if;
    end loop;
  end loop;
  return changes;
end; $$;

create or replace function public.myco_apply_draft_activity(scene jsonb, changes jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare
  change jsonb; facet text; bed_id text; area_id text;
  old_value jsonb; new_value jsonb; current_value jsonb;
  bed jsonb; areas jsonb; area jsonb;
  plan_keys text[] := array['areaPlan','plantingPlan','mulchPlan'];
begin
  for change in select value from jsonb_array_elements(changes) loop
    facet := change->>'facet'; bed_id := change->>'bed'; area_id := change->>'area';
    old_value := nullif(change->'before','null'); new_value := nullif(change->'after','null');
    bed := public.myco_activity_bed(scene,bed_id);
    if facet='garden' then
      current_value := scene->'dimensions';
    elsif facet='composters' then
      current_value := coalesce(scene->'composters','[]');
    elsif facet='bed' then
      current_value := case when new_value is null then bed else bed-plan_keys end;
    else
      if bed is null then raise exception 'Record the bed preparation first' using errcode='P4510'; end if;
      areas := public.myco_activity_areas(bed);
      select value into area from jsonb_array_elements(areas) where value->>'id'=area_id;
      if facet in ('area','prepare-area') then
        current_value := case when new_value is null or facet='prepare-area' then area else public.myco_activity_bounds(area) end;
      else
        if public.myco_activity_bounds(area) is distinct from change#>'{bounds,area}'
          or public.myco_activity_bounds(bed) is distinct from change#>'{bounds,bed}' then
          raise exception 'Record the required area layout first' using errcode='P4510';
        end if;
        current_value := case when facet='mulch' then area->'mulch' else public.myco_activity_crop(area) end;
      end if;
    end if;
    if current_value is distinct from old_value then
      raise exception 'The affected garden state changed' using errcode='P4510';
    end if;
    if facet='garden' then
      scene := jsonb_set(scene,'{dimensions}',new_value);
      continue;
    elsif facet='composters' then
      scene := jsonb_set(scene,'{composters}',new_value);
      continue;
    elsif facet='bed' then
      bed := case when new_value is not null then coalesce(bed,'{}') || new_value end;
    else
      if facet in ('area','prepare-area') then
        if facet='prepare-area' then area := public.myco_activity_clear_crop(area); end if;
        area := case when new_value is not null then coalesce(area,jsonb_build_object(
          'id',area_id,'kind','unplanted','name','','purpose','crop','mulch','[]'::jsonb,'prepared',true)) || new_value end;
      elsif facet='mulch' then
        area := jsonb_set(area,'{mulch}',new_value);
      else
        area := public.myco_activity_clear_crop(area);
        if new_value is not null then area := (area-'prepared') || new_value; end if;
      end if;
      bed := (bed-plan_keys) || jsonb_build_object('areaPlan',jsonb_build_object(
        'version',6,'respectAreaSpacing',false,'areas',public.myco_activity_replace(areas,area_id,area)));
    end if;
    scene := jsonb_set(scene,'{beds}',public.myco_activity_replace(scene->'beds',bed_id,bed));
  end loop;
  if not public.myco_valid_history_document(scene) then
    raise exception 'The work would create an invalid garden layout' using errcode='P4511';
  end if;
  return scene;
end; $$;

create or replace function public.review_garden_draft_activities(p_garden_id uuid, p_draft_id uuid, p_version bigint, p_today date)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  garden public.gardens; latest public.garden_layout_events; base jsonb; target jsonb;
  proposals jsonb := '[]'; layout jsonb; scoped jsonb; change jsonb; bed_id text; area_id text;
begin
  garden := public.myco_activity_garden(p_garden_id);
  target := public.myco_draft_document(garden,p_draft_id,p_version);
  select * into latest from public.garden_layout_events where garden_id=garden.id and deleted_at is null
    and event_date<=p_today order by event_date desc,event_order desc limit 1;
  base := coalesce(latest.display_snapshot,public.myco_activity_empty_scene(garden));
  layout := public.myco_draft_activity_changes(base,target,'layout',null,null);
  if exists (select 1 from jsonb_array_elements(layout) where value->>'facet' in ('garden','composters')) or exists (
    select 1 from jsonb_array_elements(layout) where value->>'facet'='bed' and
      not public.myco_activity_layout_fits(base,public.myco_draft_activity_changes(base,target,'layout',value->>'bed',null))
  ) then
    proposals := proposals || jsonb_build_array(jsonb_build_object('type','layout','changes',layout));
  else
    for bed_id in select distinct value->>'bed' from jsonb_array_elements(layout) order by 1 loop
      scoped := public.myco_draft_activity_changes(base,target,'layout',bed_id,null);
      if exists (select 1 from jsonb_array_elements(scoped) where value->>'facet'='bed'
        or not public.myco_activity_layout_fits(base,jsonb_build_array(value))) then
        proposals := proposals || jsonb_build_array(jsonb_build_object('type','layout','bedId',bed_id,'changes',scoped));
      else
        for change in select value from jsonb_array_elements(scoped) loop
          proposals := proposals || jsonb_build_array(jsonb_build_object('type','layout','bedId',bed_id,
            'areaId',change->>'area','changes',jsonb_build_array(change)));
        end loop;
      end if;
    end loop;
  end if;
  for change in select value from jsonb_array_elements(public.myco_draft_activity_changes(base,target,'planting',null,null)
    || public.myco_draft_activity_changes(base,target,'mulch',null,null)) loop
    area_id := change->>'area';
    proposals := proposals || jsonb_build_array(jsonb_build_object('type',
      case when change->>'facet'='crop' then 'planting' else 'mulch' end,
      'bedId',change->>'bed','areaId',area_id,'changes',jsonb_build_array(change)));
  end loop;
  return jsonb_build_object('base',base,'baseId',latest.id,'baseVersion',coalesce(latest.version,garden.version),
    'proposals',proposals,'greenManurePlanning',true,'related',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,
      'date',planned_date,'type',activity_type,'bedId',t.bed_id,'areaId',t.area_id,'changes',activity_changes,
      'seedbedPlan',seedbed_plan,'status',status,'sourceVersion',planned_source_version,
      'completedDate',completed_date,'greenManureCut',green_manure_cut-'material') order by planned_date,task_order)
      from public.garden_tasks t where t.garden_id=garden.id and t.source_draft_id=p_draft_id
      and (t.status='planned' or (t.status='completed' and (
        t.activity_type='seedbed_sowing' or t.green_manure_cut is not null or t.green_manure_sowing
      )) or (t.status='cancelled' and t.green_manure_cut is not null))),'[]'));
end; $$;

-- Fill readings describe physical bins in the recorded garden. They never
-- update draft documents or create a layout event.
create table public.garden_composter_readings (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  composter_id uuid not null,
  reading_order bigint generated always as identity,
  percent smallint not null check (percent in (0,20,40,60,80,100)),
  recorded_at timestamptz not null default clock_timestamp(),
  actor_id uuid references auth.users(id) on delete set null
);
create index garden_composter_readings_lookup_idx
  on public.garden_composter_readings(garden_id,composter_id,reading_order desc);
alter table public.garden_composter_readings enable row level security;
revoke all on public.garden_composter_readings from public,anon,authenticated;
grant select (id,garden_id,composter_id,reading_order,percent,recorded_at)
  on public.garden_composter_readings to authenticated;
create policy garden_composter_readings_read on public.garden_composter_readings for select to authenticated
using (exists(select 1 from public.gardens g where g.id=garden_id));

create function public.record_garden_composter_fill(
  p_garden_id uuid, p_composter_id uuid, p_layout_id uuid, p_layout_version bigint,
  p_expected_reading_id uuid, p_request_id uuid, p_percent integer, p_day date, p_time_zone text
) returns public.garden_composter_readings
language plpgsql security definer set search_path='' as $$
declare
  garden public.gardens;
  layout public.garden_layout_events;
  reading public.garden_composter_readings;
  actor uuid := (select auth.uid());
  today date;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_composter_id is null or p_layout_id is null or p_layout_version is null or p_request_id is null
    or p_percent is null or p_percent not in (0,20,40,60,80,100) or p_time_zone is null then
    raise exception 'Check the composter and fill level' using errcode='22023';
  end if;
  select * into reading from public.garden_composter_readings where id=p_request_id and garden_id=garden.id;
  if found then
    if reading.composter_id=p_composter_id and reading.actor_id=actor and reading.percent=p_percent then return reading; end if;
    raise exception 'Request already used' using errcode='22023';
  end if;
  today := (clock_timestamp() at time zone p_time_zone)::date;
  if today is distinct from p_day then
    raise exception 'Open the current garden before recording a fill level' using errcode='40001';
  end if;
  select * into layout from public.garden_layout_events
    where garden_id=garden.id and event_date<=today and deleted_at is null
    order by event_date desc,event_order desc limit 1 for share;
  if layout.id is distinct from p_layout_id or layout.version is distinct from p_layout_version
    or not exists(select 1 from jsonb_array_elements(layout.display_snapshot->'composters') bin where bin->>'id'=p_composter_id::text) then
    raise exception 'Recorded layout changed; refresh the garden' using errcode='40001';
  end if;
  select * into reading from public.garden_composter_readings
    where garden_id=garden.id and composter_id=p_composter_id order by reading_order desc limit 1;
  if reading.id is distinct from p_expected_reading_id then
    raise exception 'Fill level changed; refresh the composter' using errcode='40001';
  end if;
  if p_percent=coalesce(reading.percent,0) then
    raise exception 'Choose a different fill level' using errcode='22023';
  end if;
  insert into public.garden_composter_readings(id,garden_id,composter_id,percent,actor_id)
    values(p_request_id,garden.id,p_composter_id,p_percent,actor) returning * into reading;
  return reading;
end;
$$;
revoke all on function public.record_garden_composter_fill(uuid,uuid,uuid,bigint,uuid,uuid,integer,date,text)
  from public,anon,authenticated;
grant execute on function public.record_garden_composter_fill(uuid,uuid,uuid,bigint,uuid,uuid,integer,date,text)
  to authenticated;

notify pgrst, 'reload schema';
commit;
