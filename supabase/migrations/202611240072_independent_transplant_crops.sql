begin;

-- Keep the full crop pattern as a geometry template while reserving slots for
-- the crops that have yet to be transplanted.
create function public.myco_scope_transplant_crop(changes jsonb, draft jsonb, crop text) returns jsonb
language plpgsql immutable set search_path='' as $$
declare change jsonb; target_keys jsonb; all_keys jsonb; pending jsonb; result jsonb := '[]';
begin
  for change in select value from jsonb_array_elements(changes) loop
    select coalesce(jsonb_agg(key order by key) filter (where draft#>'{seedbed,links}' @>
        jsonb_build_array(jsonb_build_object('bedId',change->>'bed','areaId',change->>'area','cropKey',key))),'[]'),
      coalesce(jsonb_agg(key order by key),'[]') into target_keys, all_keys from (
      select distinct public.myco_seedbed_crop_key(entry->'plant') as key
      from jsonb_array_elements(case when change#>>'{after,pattern,kind}'='single'
        then jsonb_build_array(change#>'{after,pattern}')
        else coalesce(change#>'{after,pattern,entries}','[]') end) entry
    ) crops;
    -- The second crop can be added manually after the first one is recorded.
    if jsonb_array_length(target_keys)=1 then target_keys := all_keys; end if;
    pending := change#>'{before,pendingTransplantCropKeys}';
    if pending is not null then
      if (change->'before') - 'pendingTransplantCropKeys' is distinct from change->'after' then
        raise exception 'The partially planted area changed' using errcode='P4510';
      end if;
      if not pending ? crop then
        raise exception 'This crop has already been transplanted' using errcode='P4513';
      end if;
    end if;
    if jsonb_array_length(target_keys)>1 or pending is not null then
      change := change || jsonb_build_object('facet','transplant-crop','cropKey',crop,'cropKeys',target_keys);
    end if;
    result := result || jsonb_build_array(change);
  end loop;
  return result;
end; $$;

alter function public.myco_apply_draft_activity(jsonb,jsonb) rename to myco_apply_draft_activity_before_transplant_crops;

create function public.myco_apply_draft_activity(scene jsonb, changes jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare change jsonb; bed jsonb; area jsonb; current_crop jsonb; target_crop jsonb; pending jsonb; crop text;
begin
  if not exists (select 1 from jsonb_array_elements(changes) c where c->>'facet'='transplant-crop') then
    return public.myco_apply_draft_activity_before_transplant_crops(scene,changes);
  end if;
  for change in select value from jsonb_array_elements(changes) loop
    if change->>'facet'='transplant-crop' then
      bed := public.myco_activity_bed(scene,change->>'bed');
      select value into area from jsonb_array_elements(public.myco_activity_areas(bed))
        where value->>'id'=change->>'area';
      current_crop := public.myco_activity_crop(area);
      target_crop := change->'after';
      crop := change->>'cropKey';
      pending := current_crop->'pendingTransplantCropKeys';
      if pending is not null and current_crop - 'pendingTransplantCropKeys' = target_crop then
        if not pending ? crop then
          raise exception 'This crop has already been transplanted' using errcode='P4513';
        end if;
      elsif current_crop is not distinct from nullif(change->'before','null') then
        pending := change->'cropKeys';
      else
        raise exception 'The affected garden state changed' using errcode='P4510';
      end if;
      pending := pending - crop;
      if jsonb_array_length(pending)>0 then
        target_crop := target_crop || jsonb_build_object('pendingTransplantCropKeys',pending);
      end if;
      change := change || jsonb_build_object('facet','crop','before',current_crop,'after',target_crop);
    end if;
    scene := public.myco_apply_draft_activity_before_transplant_crops(scene,jsonb_build_array(change));
  end loop;
  return scene;
end; $$;

revoke all on function public.myco_scope_transplant_crop(jsonb,jsonb,text),
  public.myco_apply_draft_activity(jsonb,jsonb) from public, anon, authenticated;

create or replace function public.schedule_garden_draft_activities(p_garden_id uuid, p_draft_id uuid, p_version bigint,
  p_today date, p_base_id uuid, p_base_version bigint, p_request_id uuid, p_rows jsonb)
returns setof public.garden_tasks language plpgsql security definer set search_path='' as $$
declare
  garden public.gardens; latest public.garden_layout_events; receipt public.garden_activity_batches;
  base jsonb; target jsonb; raw_draft jsonb; payload jsonb; item jsonb; changes jsonb; seedbed jsonb;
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
      if crop_key is not null then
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
    elsif seedbed is not null or item ? 'transplantCropKey' then
      raise exception 'Choose a seedbed activity for seedling quantities' using errcode='22023';
    end if;
    if activity='layout' and changes='[]' then raise exception 'Choose a layout change' using errcode='22023'; end if;
    if activity='layout' and not public.myco_activity_layout_fits(base,changes) then
      raise exception 'Schedule the affected layout changes together or review the draft geometry' using errcode='P4511';
    end if;
    if exists (select 1 from jsonb_array_elements(changes) c
      where c->>'facet'='crop' and c#>'{before,pendingTransplantCropKeys}' is not null
        and (c->'before') - 'pendingTransplantCropKeys' = c->'after') then
      raise exception 'Finish transplanting the remaining crops separately' using errcode='P4510';
    end if;
    if exists (
      select 1 from public.garden_tasks t where t.garden_id=garden.id and t.status='planned' and
        ((changes<>'[]' and exists (select 1 from jsonb_array_elements(changes) c
          cross join lateral jsonb_array_elements(t.activity_changes) pending
          where ((c->>'facet'=pending->>'facet' and
              (c->>'facet'<>'transplant-crop' or c->>'cropKey'=pending->>'cropKey' or c->'after' is distinct from pending->'after'))
            or (c->>'facet' in ('crop','transplant-crop') and pending->>'facet' in ('crop','transplant-crop')
              and c->>'facet'<>pending->>'facet') or
            (c->>'facet' in ('area','prepare-area') and pending->>'facet' in ('area','prepare-area')))
            and c->'bed'=pending->'bed' and c->'area'=pending->'area'))
        or (seedbed is not null and t.activity_type=activity and t.source_draft_id=p_draft_id and t.seedbed_plan=seedbed))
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

alter function public.review_garden_draft_activities(uuid,uuid,bigint,date) rename to myco_review_before_transplant_crops;

create function public.review_garden_draft_activities(p_garden_id uuid, p_draft_id uuid, p_version bigint, p_today date)
returns jsonb language sql security definer set search_path='' as $$
  select public.myco_review_before_transplant_crops(p_garden_id,p_draft_id,p_version,p_today)
    || '{"independentTransplantCrops":true}'::jsonb
$$;
revoke all on function public.myco_review_before_transplant_crops(uuid,uuid,bigint,date),
  public.review_garden_draft_activities(uuid,uuid,bigint,date) from public, anon, authenticated;
grant execute on function public.review_garden_draft_activities(uuid,uuid,bigint,date) to authenticated;

notify pgrst, 'reload schema';
commit;
