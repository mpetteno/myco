begin;

alter table public.garden_tasks add column completed_transplant_positions jsonb;

-- Use the same row, pattern component and column indexes as the planting preview.
-- Existing format-6 validation bounds the number of positions before enumeration.
create function public.myco_transplant_positions(area jsonb)
returns table (position_id text, crop_key text)
language plpgsql immutable set search_path='' as $$
declare
  pattern jsonb := area->'pattern'; kind text := pattern->>'kind';
  entries jsonb; steps numeric[]; weights numeric[]; lengths numeric[]; remainders numeric[];
  counts integer[] := '{}';
  minimum numeric; along_size numeric; along_near numeric; along_far numeric; across_span numeric;
  rows integer; n integer; row_no integer; column_no integer; component integer;
  span numeric; section_near numeric; section_far numeric; gap numeric;
  cells numeric; total_weight numeric; remaining integer; winner integer;
begin
  if coalesce(public.myco_pattern_row_candidates(area),0) not between 1 and 20000 then return; end if;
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
        crop_key := public.myco_seedbed_crop_key(entries->component->'plant');
        return next;
      end loop;
    else
      for i in 1..n loop
        if kind='alternating' and row_no%n<>i-1 then continue; end if;
        crop_key := public.myco_seedbed_crop_key((entries->(i-1))->'plant');
        for column_no in 0..counts[i]-1 loop
          position_id := concat(row_no,':',i-1,':',column_no);
          return next;
        end loop;
      end loop;
    end if;
  end loop;
end; $$;

create function public.myco_position_crop(crop jsonb) returns jsonb
language sql immutable set search_path='' as $$
  select crop - array['pendingTransplantCropKeys','occupiedPlantPositions']
$$;

create function public.myco_occupied_positions(area jsonb, target_crop jsonb) returns jsonb
language sql immutable set search_path='' as $$
  select case when public.myco_position_crop(public.myco_activity_crop(area)) is distinct from target_crop then '[]'::jsonb
    when area ? 'occupiedPlantPositions' then area->'occupiedPlantPositions'
    else coalesce((select jsonb_agg(p.position_id order by p.position_id)
      from public.myco_transplant_positions(area) p
      where not coalesce(area->'pendingTransplantCropKeys' ? p.crop_key,false)), '[]'::jsonb) end
$$;

create function public.myco_scope_transplant_positions(change jsonb, batch jsonb, base jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare
  positions jsonb := batch->'positions'; target_crop jsonb := public.myco_position_crop(nullif(change->'after','null'));
  current_area jsonb; occupied jsonb;
begin
  if jsonb_typeof(positions) is distinct from 'array' or coalesce(batch->>'source','') not in ('seedbed','external')
    or coalesce(batch->>'cropKey','')='' or target_crop->>'kind' is distinct from 'rows' then
    raise exception 'Choose transplant positions and a seedling source' using errcode='P4525';
  end if;
  if jsonb_array_length(positions) not between 1 and 20000 then
    raise exception 'Choose at least one transplant position' using errcode='P4525';
  end if;
  if (select count(distinct value) from jsonb_array_elements(positions))<>jsonb_array_length(positions)
    or (select count(*) from public.myco_transplant_positions(target_crop || (change#>'{bounds,area}')) slot
      join jsonb_array_elements_text(positions) p(id) on p.id=slot.position_id
      where slot.crop_key=batch->>'cropKey')<>jsonb_array_length(positions) then
    raise exception 'Review the transplant positions for this crop' using errcode='P4525';
  end if;
  select value into current_area from jsonb_array_elements(public.myco_activity_areas(public.myco_activity_bed(base,change->>'bed')))
    where value->>'id'=change->>'area';
  if current_area ? 'occupiedPlantPositions' and
    (public.myco_position_crop(public.myco_activity_crop(current_area)) is distinct from target_crop
      or public.myco_activity_bounds(current_area) is distinct from change#>'{bounds,area}') then
    raise exception 'Prepare the partially planted area before changing its layout' using errcode='P4510';
  end if;
  occupied := public.myco_occupied_positions(current_area,target_crop);
  if exists (select 1 from jsonb_array_elements_text(positions) p(id)
    join jsonb_array_elements_text(occupied) o(id) using (id)) then
    raise exception 'Some transplant positions are already planted' using errcode='P4513';
  end if;
  return change || jsonb_build_object('facet','transplant-positions','after',target_crop,'cropKey',batch->>'cropKey',
    'transplantBatch',jsonb_build_object('cropKey',batch->>'cropKey','source',batch->>'source','positions',positions));
end; $$;

alter function public.myco_apply_draft_activity(jsonb,jsonb) rename to myco_apply_before_transplant_positions;

create function public.myco_apply_draft_activity(scene jsonb, changes jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare
  change jsonb; bed jsonb; area jsonb; current_crop jsonb; target_crop jsonb; completed jsonb; occupied jsonb;
  applied jsonb := '[]';
begin
  for change in select value from jsonb_array_elements(changes) loop
    bed := public.myco_activity_bed(scene,change->>'bed');
    select value into area from jsonb_array_elements(public.myco_activity_areas(bed))
      where value->>'id'=change->>'area';
    current_crop := public.myco_activity_crop(area);
    if change->>'facet'='transplant-positions' then
      completed := change->'completedPositions';
      target_crop := change->'after';
      if jsonb_typeof(completed) is distinct from 'array' then
        raise exception 'Choose the positions you actually transplanted' using errcode='P4525';
      end if;
      if public.myco_activity_bounds(area) is distinct from change#>'{bounds,area}'
        or public.myco_activity_bounds(bed) is distinct from change#>'{bounds,bed}' then
        raise exception 'Record the required area layout first' using errcode='P4510';
      end if;
      if public.myco_position_crop(current_crop) is distinct from target_crop
        and current_crop is distinct from nullif(change->'before','null') then
        raise exception 'The affected garden state changed' using errcode='P4510';
      end if;
      occupied := public.myco_occupied_positions(area,target_crop);
      if exists (select 1 from jsonb_array_elements_text(completed) p(id)
        join jsonb_array_elements_text(occupied) o(id) using (id)) then
        raise exception 'Some transplant positions are already planted' using errcode='P4513';
      end if;
      select jsonb_agg(value order by value) into occupied from jsonb_array_elements(occupied || completed);
      if jsonb_array_length(occupied)=(select count(*) from public.myco_transplant_positions(target_crop || (change#>'{bounds,area}'))) then
        change := change || jsonb_build_object('facet','crop','before',current_crop,'after',target_crop);
      else
        change := change || jsonb_build_object('facet','crop','before',current_crop,
          'after',target_crop || jsonb_build_object('occupiedPlantPositions',occupied));
      end if;
    elsif area ? 'occupiedPlantPositions' then
      if change->>'facet'='transplant-crop' or (change->>'facet'='crop'
        and public.myco_position_crop(current_crop) = change->'after') then
        raise exception 'Record the remaining transplant positions separately' using errcode='P4510';
      end if;
      if change->>'facet'='area' and nullif(change->'after','null') is not null
        and (area->'widthCm',area->'lengthCm') is distinct from (change#>'{after,widthCm}',change#>'{after,lengthCm}') then
        raise exception 'Prepare the partially planted area before resizing it' using errcode='P4510';
      end if;
    end if;
    applied := applied || jsonb_build_array(change);
  end loop;
  return public.myco_apply_before_transplant_positions(scene,applied);
end; $$;

create or replace function public.schedule_garden_draft_activities(p_garden_id uuid, p_draft_id uuid, p_version bigint,
  p_today date, p_base_id uuid, p_base_version bigint, p_request_id uuid, p_rows jsonb)
returns setof public.garden_tasks language plpgsql security definer set search_path='' as $$
declare
  garden public.gardens; latest public.garden_layout_events; receipt public.garden_activity_batches;
  base jsonb; target jsonb; raw_draft jsonb; payload jsonb; item jsonb; changes jsonb; seedbed jsonb; batch jsonb; batch_size integer;
  bed jsonb; area_number integer; bed_id text; area_id text; activity text; planned date;
  ids uuid[] := '{}'; task_id uuid;
  cut jsonb; sowing public.garden_tasks; material jsonb; target_area jsonb; next_crop_date date;
  crop_key text; is_green_manure_sowing boolean; frozen_work jsonb; area_changes jsonb; area_review jsonb;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_draft_id is null or p_request_id is null or p_today is null or p_base_version is null
    or jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows)=0 then
    raise exception 'Choose activities to schedule' using errcode='22023';
  end if;
  payload := jsonb_build_array(p_draft_id,p_version,p_today,p_base_id,p_base_version,p_rows);
  select * into receipt from public.garden_activity_batches where garden_id=garden.id and request_id=p_request_id;
  if found then
    if receipt.actor_id is distinct from (select auth.uid()) or receipt.payload is distinct from payload then
      raise exception 'Request already used' using errcode='22023';
    end if;
    return query select t.* from public.garden_tasks t where t.id=any(receipt.task_ids) order by t.task_order;
    return;
  end if;
  target := public.myco_draft_document(garden,p_draft_id,p_version);
  select document into raw_draft from public.garden_drafts where id=p_draft_id;
  select * into latest from public.garden_layout_events where garden_id=garden.id and deleted_at is null
    and event_date<=p_today order by event_date desc,event_order desc limit 1;
  if latest.id is distinct from p_base_id or coalesce(latest.version,garden.version) is distinct from p_base_version then
    raise exception 'Recorded garden changed; review the schedule again' using errcode='40001';
  end if;
  base := coalesce(latest.display_snapshot,public.myco_activity_empty_scene(garden));
  for item in select value from jsonb_array_elements(p_rows) loop
    activity := item->>'activityType'; bed_id := nullif(item->>'bedId',''); area_id := nullif(item->>'areaId','');
    planned := (item->>'plannedDate')::date;
    if activity is null or activity not in ('layout','planting','mulch','care','harvest','other','seedbed_sowing','transplant','apply_product','prepare_ground')
      or planned is null or planned not between date '0001-01-01' and date '9999-12-31'
      or coalesce(length(btrim(item->>'title')),0) not between 1 and 120
      or length(coalesce(item->>'notes',''))>2000 or length(coalesce(item->>'workRecap',''))>4000
      or not public.myco_valid_task_work(coalesce(item->'workItems','[]'))
      or (area_id is not null and bed_id is null)
      or (activity='seedbed_sowing' and bed_id is not null) then
      raise exception 'Check the activity details' using errcode='22023';
    end if;
    bed := coalesce(public.myco_activity_bed(target,bed_id),public.myco_activity_bed(base,bed_id));
    select n::integer into area_number from (
      select value,n from jsonb_array_elements(public.myco_activity_areas(public.myco_activity_bed(target,bed_id)))
        with ordinality a(value,n) where value->>'id'=area_id
      union all
      select value,n from jsonb_array_elements(public.myco_activity_areas(public.myco_activity_bed(base,bed_id)))
        with ordinality a(value,n) where value->>'id'=area_id
    ) areas limit 1;
    if (bed_id is not null and bed is null) or (area_id is not null and area_number is null) then
      raise exception 'Choose an existing activity scope' using errcode='22023';
    end if;
    area_changes := null;
    frozen_work := null;
    if item#>'{bedPreparation,areaChanges}' is not null then
      if activity<>'prepare_ground' or bed_id is null or
        (area_id is null and (item#>'{bedPreparation,application}' is distinct from 'null'::jsonb or item ? 'groundAnchor')) then
        raise exception 'Choose a bed preparation for the area changes' using errcode='22023';
      end if;
      area_review := coalesce(area_review,public.myco_review_bed_area_preparation(
        public.myco_review_draft_activities_before_preparation(p_garden_id,p_draft_id,p_version,p_today)
      ));
      select p->'changes' into area_changes from jsonb_array_elements(area_review->'proposals') p
        where p->>'bedId'=bed_id and p->>'preparationAreaChanges'='true';
      if area_changes is null or area_changes is distinct from item#>'{bedPreparation,areaChanges}' then
        raise exception 'Review the bed area changes again' using errcode='40001';
      end if;
      if not public.myco_activity_layout_fits(base,area_changes) then
        raise exception 'Review the affected layout changes together' using errcode='P4511';
      end if;
    end if;
    if activity in ('apply_product','prepare_ground') then
      if area_changes is null or area_id is not null then
        frozen_work := public.myco_frozen_ground_work(raw_draft,item,garden.id,ids,p_draft_id,base);
      end if;
      if exists (select 1 from public.garden_tasks t where t.garden_id=garden.id and t.status in ('planned','completed')
        and t.ground_work#>>'{work,id}'=frozen_work#>>'{work,id}') then
        raise exception 'This work already has a pending or completed activity' using errcode='P4513';
      end if;
    elsif item ? 'groundWorkId' or item ? 'groundAnchor' or item ? 'bedPreparation' then
      raise exception 'Choose a product or preparation activity' using errcode='22023';
    end if;
    seedbed := item->'seedbedPlan';
    batch := item->'transplantBatch';
    cut := item->'greenManureCut';
    is_green_manure_sowing := coalesce(item->'greenManureSowing'='true'::jsonb,false);
    if cut is not null then
      if activity<>'mulch' or area_id is null or jsonb_typeof(cut)<>'object'
        or coalesce(cut->>'profile','') not in ('autumn','spring') or seedbed is not null then
        raise exception 'Choose a green manure profile and area' using errcode='22023';
      end if;
      next_crop_date := (cut->>'nextCropDate')::date;
      if next_crop_date not between date '0001-01-01' and date '9999-12-31' then
        raise exception 'Check the next crop date' using errcode='22023';
      end if;
      select * into sowing from public.garden_tasks t where t.garden_id=garden.id and t.source_draft_id=p_draft_id
        and t.green_manure_sowing and t.bed_id=(item->>'bedId') and t.area_id=(item->>'areaId')
        and t.status in ('planned','completed') and t.activity_changes#>>'{0,after,purpose}'='green_manure'
        and t.activity_changes#>>'{0,after,sowing,kind}'='mixture'
        and case when cut->>'sowingId' is null then t.id=any(ids) else t.id=(cut->>'sowingId')::uuid end;
      select value into target_area from jsonb_array_elements(public.myco_activity_areas(
        public.myco_activity_bed(target,bed_id))) where value->>'id'=area_id;
      if sowing.id is null or public.myco_activity_crop(target_area) is distinct from sowing.activity_changes#>'{0,after}' then
        raise exception 'Choose the linked green manure sowing' using errcode='P4518';
      end if;
      if planned<coalesce(sowing.completed_date,sowing.planned_date) then
        raise exception 'The cut must follow sowing' using errcode='P4519';
      end if;
      if exists (select 1 from public.garden_tasks t
        where t.green_manure_cut->>'sowingId'=sowing.id::text and t.status in ('planned','completed')) then
        raise exception 'This sowing already has a cutting activity' using errcode='P4513';
      end if;
      select jsonb_build_object('id',m.id,'name',m.name,'notes',m.notes,'version',m.version,
        'categoryId',c.id,'categoryCode',c.code) into material
      from public.mulch_types m join public.mulch_categories c on c.id=m.category_id
      where c.code='organic' and (m.id='0aa4fce9-5b3e-45c1-8a4c-a38636dde995' or lower(btrim(m.name))='green manure cuttings')
      order by (m.id='0aa4fce9-5b3e-45c1-8a4c-a38636dde995') desc limit 1;
      if material is null then
        raise exception 'The cuttings material is unavailable' using errcode='P4518';
      end if;
      cut := jsonb_strip_nulls(jsonb_build_object('profile',cut->>'profile','sowingId',sowing.id,
        'nextCropDate',next_crop_date,'material',material));
      changes := public.myco_activity_change('green-manure-cut',bed_id,area_id,null,null);
    else
      changes := coalesce(area_changes,public.myco_draft_activity_changes(base,target,activity,bed_id,area_id));
    end if;
    if is_green_manure_sowing and (activity<>'planting' or area_id is null or jsonb_array_length(changes)<>1
      or changes#>>'{0,after,purpose}' is distinct from 'green_manure'
      or changes#>>'{0,after,sowing,kind}' is distinct from 'mixture') then
      raise exception 'Choose a green manure sowing' using errcode='P4518';
    end if;
    if activity in ('seedbed_sowing','transplant') then
      if not public.myco_valid_seedbed_task_plan(seedbed,raw_draft,activity,bed_id) or exists (
        select 1 from jsonb_array_elements(seedbed) line cross join lateral jsonb_array_elements(line->'sources') source
          where area_id is not null and source->>'areaId'<>area_id
      ) then raise exception 'Review the seedbed quantities and destinations' using errcode='P4502'; end if;
      if activity='transplant' then
        select coalesce(jsonb_agg(change order by n),'[]') into changes
        from jsonb_array_elements(changes) with ordinality as c(change,n)
        where exists (select 1 from jsonb_array_elements(seedbed) line
          cross join lateral jsonb_array_elements(line->'sources') source
          where source->>'bedId'=change->>'bed' and source->>'areaId'=change->>'area');
      end if;
      crop_key := item->>'transplantCropKey';
      if batch is not null then
        if activity<>'transplant' or area_id is null or jsonb_array_length(seedbed)<>1 or jsonb_array_length(changes)<>1
          or batch->>'cropKey' is distinct from public.myco_seedbed_crop_key(seedbed#>'{0,plant}') then
          raise exception 'Choose one crop and area for the transplant positions' using errcode='P4525';
        end if;
        changes := jsonb_build_array(public.myco_scope_transplant_positions(changes->0,batch,base));
        batch_size := jsonb_array_length(batch->'positions');
        seedbed := jsonb_set(jsonb_set(seedbed,'{0,planned}',to_jsonb(batch_size)),'{0,sources,0,count}',to_jsonb(batch_size));
      elsif crop_key is not null then
        if activity <> 'transplant' or area_id is null or jsonb_array_length(seedbed) <> 1
          or crop_key is distinct from public.myco_seedbed_crop_key(seedbed#>'{0,plant}') then
          raise exception 'Choose one crop to transplant' using errcode='P4502';
        end if;
        changes := public.myco_scope_transplant_crop(changes, raw_draft, crop_key);
        if exists (
          select 1 from jsonb_array_elements(changes) c
          join public.garden_tasks t on t.garden_id=garden.id and t.source_draft_id=p_draft_id
            and t.status='completed' and t.activity_type='transplant'
            and t.bed_id=c->>'bed' and t.area_id=c->>'area'
          cross join lateral jsonb_array_elements(t.activity_changes) completed
          where c->>'facet'='transplant-crop' and c->'before'=c->'after'
            and completed->>'cropKey'=crop_key and completed->'after'=c->'after'
        ) then raise exception 'This crop has already been transplanted' using errcode='P4513'; end if;
      end if;
    elsif seedbed is not null or item ?| array['transplantCropKey','transplantBatch'] then
      raise exception 'Choose a seedbed activity for seedling quantities' using errcode='22023';
    end if;
    if activity='layout' and changes='[]' then raise exception 'Choose a layout change' using errcode='22023'; end if;
    if activity='layout' and not public.myco_activity_layout_fits(base,changes) then
      raise exception 'Schedule the affected layout changes together or review the draft geometry' using errcode='P4511';
    end if;
    if exists (select 1 from jsonb_array_elements(changes) c
      where c->>'facet'='crop' and (c->'before') ?| array['pendingTransplantCropKeys','occupiedPlantPositions']
        and public.myco_position_crop(c->'before') = c->'after') then
      raise exception 'Finish transplanting the remaining crops separately' using errcode='P4510';
    end if;
    if exists (
      select 1 from public.garden_tasks t where t.garden_id=garden.id and t.status='planned' and
        ((changes<>'[]' and exists (select 1 from jsonb_array_elements(changes) c
          cross join lateral jsonb_array_elements(t.activity_changes) pending
          where ((c->>'facet'=pending->>'facet' and
              case c->>'facet'
                when 'transplant-crop' then c->>'cropKey'=pending->>'cropKey' or c->'after' is distinct from pending->'after'
                when 'transplant-positions' then c->'after' is distinct from pending->'after' or c->'bounds' is distinct from pending->'bounds'
                  or exists (select 1 from jsonb_array_elements_text(c#>'{transplantBatch,positions}') p(id)
                    join jsonb_array_elements_text(pending#>'{transplantBatch,positions}') q(id) using (id))
                else true end)
            or (c->>'facet' in ('crop','transplant-crop','transplant-positions') and pending->>'facet' in ('crop','transplant-crop','transplant-positions')
              and c->>'facet'<>pending->>'facet') or
            (c->>'facet' in ('area','prepare-area') and pending->>'facet' in ('area','prepare-area')))
            and c->'bed'=pending->'bed' and c->'area'=pending->'area'))
        or (batch is null and seedbed is not null and t.activity_type=activity and t.source_draft_id=p_draft_id and t.seedbed_plan=seedbed))
    ) then raise exception 'This work already has a pending activity' using errcode='P4513'; end if;
    task_id := gen_random_uuid();
    insert into public.garden_tasks (id,garden_id,bed_id,bed_name,area_id,area_number,activity_type,planned_date,title,notes,
      work_recap,work_items,planned_snapshot,seedbed_plan,activity_changes,source_draft_id,planned_source_kind,planned_source_version,
      green_manure_sowing,green_manure_cut,ground_work,
      created_by,last_request_id,last_request_actor,last_request_payload)
    values(task_id,garden.id,bed_id,bed->>'name',area_id,area_number,activity,planned,btrim(item->>'title'),btrim(coalesce(item->>'notes','')),
      btrim(coalesce(item->>'workRecap','')),coalesce(item->'workItems','[]'),target,seedbed,changes,p_draft_id,'draft',p_version,
      is_green_manure_sowing,cut,frozen_work,
      (select auth.uid()),p_request_id,(select auth.uid()),jsonb_build_array('schedule-draft-activities'));
    ids := array_append(ids,task_id);
  end loop;
  insert into public.garden_activity_batches values(garden.id,p_request_id,(select auth.uid()),payload,ids);
  return query select t.* from public.garden_tasks t where t.id=any(ids) order by t.task_order;
end; $$;

alter function public.complete_garden_seedbed_task(uuid,uuid,bigint,uuid,date,text,boolean,jsonb)
  rename to myco_complete_seedbed_before_transplant_positions;

create function public.complete_garden_seedbed_task(
  p_garden_id uuid,p_task_id uuid,p_expected_version bigint,p_request_id uuid,
  p_completed_date date,p_notes text,p_confirmed boolean,p_actual jsonb
) returns public.garden_tasks language plpgsql security definer set search_path='' as $$
declare
  garden public.gardens; task public.garden_tasks; recorded public.garden_layout_events;
  batch jsonb; actual jsonb; completed jsonb; payload jsonb; line jsonb; field text; quantity numeric;
begin
  garden := public.myco_activity_garden(p_garden_id);
  select * into task from public.garden_tasks where id=p_task_id and garden_id=garden.id for update;
  batch := task.activity_changes#>'{0,transplantBatch}';
  if batch is null then
    return public.myco_complete_seedbed_before_transplant_positions(
      p_garden_id,p_task_id,p_expected_version,p_request_id,p_completed_date,p_notes,p_confirmed,p_actual);
  end if;
  if p_request_id is null or p_expected_version is null or p_expected_version<1
    or p_confirmed is distinct from true or p_completed_date is null
    or p_completed_date not between date '0001-01-01' and date '9999-12-31'
    or length(coalesce(p_notes,''))>2000 or jsonb_typeof(p_actual) is distinct from 'array' then
    raise exception 'Check the completed date and transplant positions' using errcode='P4525';
  end if;
  payload := jsonb_build_array('complete-seedbed',p_completed_date,btrim(coalesce(p_notes,'')),p_actual);
  if task.last_request_id=p_request_id and task.last_request_actor=(select auth.uid()) then
    if task.last_request_payload=payload and task.status='completed' then return task; end if;
    raise exception 'Request already used' using errcode='22023';
  end if;
  if task.version<>p_expected_version or task.status<>'planned' then
    raise exception 'Plan changed; review again' using errcode='40001';
  end if;
  actual := p_actual->0;
  completed := actual->'positions';
  if jsonb_array_length(p_actual)<>1 or jsonb_typeof(completed) is distinct from 'array' then
    raise exception 'Choose the positions you actually transplanted' using errcode='P4525';
  end if;
  if jsonb_array_length(completed)=0 or not (batch->'positions' @> completed)
    or (select count(distinct value) from jsonb_array_elements(completed))<>jsonb_array_length(completed)
    or actual->'actual' is distinct from to_jsonb(jsonb_array_length(completed)) then
    raise exception 'Review the actual transplant positions for this batch' using errcode='P4525';
  end if;
  foreach field in array array['lost','discarded'] loop
    if jsonb_typeof(actual->field) is distinct from 'number' then
      raise exception 'Enter whole seedbed quantities' using errcode='P4502';
    end if;
    quantity := (actual->>field)::numeric;
    if quantity<>trunc(quantity) or quantity not between 0 and 2147483647
      or (batch->>'source'='external' and quantity<>0) then
      raise exception 'Enter whole seedbed quantities for seedbed stock' using errcode='P4502';
    end if;
  end loop;

  task.activity_changes := jsonb_set(task.activity_changes,'{0,completedPositions}',completed,true);
  recorded := public.myco_record_draft_activity(garden,task,p_completed_date,btrim(coalesce(p_notes,'')),p_request_id);
  if batch->>'source'='seedbed' then
    line := task.seedbed_plan->0;
    insert into public.garden_seedbed_events(id,garden_id,task_id,layout_event_id,event_date,kind,notes,changes)
    values(p_request_id,garden.id,task.id,recorded.id,p_completed_date,'transplant',btrim(coalesce(p_notes,'')),
      jsonb_build_array(jsonb_build_object('plant',line->'plant','sown',0,'transplanted',actual->'actual',
        'lost',actual->'lost','discarded',actual->'discarded','area',line#>'{sources,0}')));
    perform public.myco_check_seedbed_balance(garden.id);
  end if;
  update public.garden_tasks set status='completed',completed_date=p_completed_date,completed_notes=btrim(coalesce(p_notes,'')),
    completion_event_id=recorded.id,completed_transplant_positions=completed,version=version+1,updated_at=clock_timestamp(),
    last_request_id=p_request_id,last_request_actor=(select auth.uid()),last_request_payload=payload
  where id=task.id returning * into task;
  return task;
end; $$;

alter function public.review_garden_draft_activities(uuid,uuid,bigint,date) rename to myco_review_before_transplant_positions;

create function public.review_garden_draft_activities(p_garden_id uuid,p_draft_id uuid,p_version bigint,p_today date)
returns jsonb language sql security definer set search_path='' as $$
  with reviewed as (
    select public.myco_review_before_transplant_positions(p_garden_id,p_draft_id,p_version,p_today) as info
  )
  select jsonb_set(info,'{related}',coalesce((
    select jsonb_agg(case when t.activity_changes#>'{0,transplantBatch}' is not null then
      entry || jsonb_strip_nulls(jsonb_build_object('transplantBatch',t.activity_changes#>'{0,transplantBatch}',
        'completedTransplantPositions',t.completed_transplant_positions))
      else entry end order by ord)
    from jsonb_array_elements(info->'related') with ordinality as r(entry,ord)
    left join public.garden_tasks t on t.id=(entry->>'id')::uuid and t.garden_id=p_garden_id
  ),'[]')) || jsonb_build_object('transplantPositions',true,
    'transplantReservations',coalesce((
      select jsonb_agg(jsonb_build_object('id',t.id,'bedId',t.bed_id,'areaId',t.area_id,'changes',t.activity_changes))
      from public.garden_tasks t where t.garden_id=p_garden_id and t.status='planned' and t.activity_type='transplant'
    ),'[]'))
  from reviewed
$$;

revoke all on function public.myco_transplant_positions(jsonb),public.myco_position_crop(jsonb),
  public.myco_occupied_positions(jsonb,jsonb),public.myco_scope_transplant_positions(jsonb,jsonb,jsonb),
  public.myco_apply_before_transplant_positions(jsonb,jsonb),public.myco_apply_draft_activity(jsonb,jsonb),
  public.myco_complete_seedbed_before_transplant_positions(uuid,uuid,bigint,uuid,date,text,boolean,jsonb),
  public.myco_review_before_transplant_positions(uuid,uuid,bigint,date),
  public.complete_garden_seedbed_task(uuid,uuid,bigint,uuid,date,text,boolean,jsonb),
  public.review_garden_draft_activities(uuid,uuid,bigint,date) from public,anon,authenticated;
grant execute on function public.complete_garden_seedbed_task(uuid,uuid,bigint,uuid,date,text,boolean,jsonb),
  public.review_garden_draft_activities(uuid,uuid,bigint,date) to authenticated;

notify pgrst,'reload schema';
commit;
