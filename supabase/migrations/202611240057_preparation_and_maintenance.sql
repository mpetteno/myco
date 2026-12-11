begin;

-- Keep existing rule records and snapshots readable during the frontend rollout.
revoke insert, update on public.ground_work_rules from authenticated;
revoke insert(crop_id,cultivar_id,replaces_id,product_id,category_id,title,instructions,italian_title,italian_instructions,source_url,
  stage,min_days,max_days,history_kind,history_crop_id,history_family_id,lookback_days,preparation,archived),
  update(crop_id,cultivar_id,replaces_id,product_id,category_id,title,instructions,italian_title,italian_instructions,source_url,
  stage,min_days,max_days,history_kind,history_crop_id,history_family_id,lookback_days,preparation,archived)
  on public.ground_work_rules from authenticated;

alter table public.product_categories
  add column rate_amount numeric,
  add column rate_unit text,
  add constraint product_categories_rate check (
    (rate_amount is null and rate_unit is null) or
    (rate_amount is not null and rate_amount>0 and rate_amount<=9007199254740991
      and rate_unit is not null and rate_unit in ('g','kg','mL','L'))
  );
grant insert(rate_amount,rate_unit),update(rate_amount,rate_unit) on public.product_categories to authenticated;

alter table public.plant_guidance
  add column preparation_category_id uuid references public.product_categories(id),
  add column irrigation_l_m2_per_watering numeric check(irrigation_l_m2_per_watering>0 and irrigation_l_m2_per_watering<=9007199254740991);
grant insert(preparation_category_id,irrigation_l_m2_per_watering),update(preparation_category_id,irrigation_l_m2_per_watering)
  on public.plant_guidance to authenticated;

create table public.preparation_rates (
  id uuid primary key default gen_random_uuid(),
  crop_id uuid not null references public.plant_types(id) on delete cascade,
  cultivar_id uuid,
  foreign key(cultivar_id,crop_id) references public.plant_cultivars(id,plant_type_id) on delete cascade,
  category_id uuid references public.product_categories(id),
  product_id uuid references public.products(id),
  rate_amount numeric not null check(rate_amount>0 and rate_amount<=9007199254740991),
  rate_unit text not null check(rate_unit in ('g','kg','mL','L')),
  version bigint not null default 1,
  updated_at timestamptz not null default now(),
  check(num_nonnulls(category_id,product_id)=1),
  unique nulls not distinct(crop_id,cultivar_id,category_id,product_id)
);
alter table public.preparation_rates enable row level security;
revoke all on public.preparation_rates from public,anon,authenticated;
grant select,delete on public.preparation_rates to authenticated;
grant insert(crop_id,cultivar_id,category_id,product_id,rate_amount,rate_unit),
  update(category_id,product_id,rate_amount,rate_unit) on public.preparation_rates to authenticated;
create policy preparation_rates_read on public.preparation_rates for select to authenticated using (true);
create policy preparation_rates_manage on public.preparation_rates for all to authenticated
  using(exists(select 1 from public.catalogue_administrators where user_id=(select auth.uid())))
  with check(exists(select 1 from public.catalogue_administrators where user_id=(select auth.uid())));
create trigger preparation_rates_version before update on public.preparation_rates
  for each row execute function public.myco_version_catalogue_entry();

alter table public.garden_tasks
  drop constraint garden_tasks_ground_work,
  add constraint garden_tasks_ground_work check (
    (ground_work is not null)=(activity_type in ('apply_product','prepare_ground'))
    and (ground_work is null or (bed_id is not null and activity_changes='[]'::jsonb
      and ground_work#>>'{work,type}' is not distinct from activity_type))
    and (ground_work->'product' is null or area_id is not null)
    and (activity_type<>'apply_product' or (area_id is not null and ground_work->'product' is not null))
    and (actual_product_amount is not null)=(ground_work->'product' is not null and status='completed')
    and (actual_product_amount is null or actual_product_amount>0 and actual_product_amount<=9007199254740991)
  );

alter function public.review_garden_draft_activities(uuid,uuid,bigint,date) rename to myco_review_draft_activities_before_preparation;
revoke all on function public.myco_review_draft_activities_before_preparation(uuid,uuid,bigint,date) from public,anon,authenticated;
create function public.review_garden_draft_activities(p_garden_id uuid,p_draft_id uuid,p_version bigint,p_today date)
returns jsonb language sql security definer set search_path='' as $$
  select public.myco_review_draft_activities_before_preparation(p_garden_id,p_draft_id,p_version,p_today)
    || '{"bedPreparationPlanning":true}'::jsonb
$$;
revoke all on function public.review_garden_draft_activities(uuid,uuid,bigint,date) from public,anon,authenticated;
grant execute on function public.review_garden_draft_activities(uuid,uuid,bigint,date) to authenticated;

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
revoke all on function public.myco_save_crop_editor(uuid,uuid,bigint,bigint,jsonb,jsonb) from public,anon;
grant execute on function public.myco_save_crop_editor(uuid,uuid,bigint,bigint,jsonb,jsonb) to authenticated;

create function public.myco_frozen_ground_work(raw_draft jsonb, item jsonb, garden_id uuid, ids uuid[], draft_id uuid, base jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare bed jsonb; area jsonb; work jsonb; bounds jsonb; amount numeric; product public.products;
  anchor jsonb; anchor_task public.garden_tasks; application jsonb; planting jsonb; normalized_area jsonb;
  preparation jsonb := item->'bedPreparation';
begin
  bed := public.myco_activity_bed(raw_draft,item->>'bedId');
  if item->>'areaId' is not null then
    select value into area from jsonb_array_elements(public.myco_activity_areas(bed)) where value->>'id'=item->>'areaId';
    if area is null then raise exception 'Choose a saved area' using errcode='22023'; end if;
  end if;
  if preparation is not null then
    if item->>'activityType' is distinct from 'prepare_ground' or area is null or (preparation->>'id')::uuid is null
      or not (preparation ? 'application') then raise exception 'Choose an area and review the preparation' using errcode='22023'; end if;
    select value into normalized_area from jsonb_array_elements(public.myco_activity_areas(bed)) where value->>'id'=item->>'areaId';
    planting := public.myco_activity_crop(normalized_area-'groundWork');
    if planting is null or not (
      exists(select 1 from jsonb_array_elements(public.myco_draft_activity_changes(base,public.myco_strip_ground_work(raw_draft),
        'planting',item->>'bedId',item->>'areaId')) c where c->>'facet'='crop' and c->'after'=planting)
      or exists(select 1 from public.garden_tasks t cross join lateral jsonb_array_elements(t.activity_changes) c
        where t.garden_id=myco_frozen_ground_work.garden_id and t.source_draft_id=draft_id and t.status='planned'
          and t.activity_type in ('planting','transplant') and t.bed_id=item->>'bedId' and t.area_id=item->>'areaId'
          and c->>'facet'='crop' and c->'after'=planting)
    ) then raise exception 'Review the upcoming planting in this area' using errcode='40001'; end if;

    if exists (select 1 from public.garden_tasks t
      where t.garden_id=myco_frozen_ground_work.garden_id and t.source_draft_id=draft_id and t.status in ('planned','completed')
        and t.area_id=item->>'areaId' and t.bed_id=item->>'bedId' and t.ground_work->'planting'=planting
        and not exists(select 1 from public.garden_tasks p cross join lateral jsonb_array_elements(p.activity_changes) c
          where p.garden_id=t.garden_id and p.source_draft_id=draft_id and p.bed_id=t.bed_id and p.area_id=t.area_id
            and p.status='completed' and p.activity_type in ('planting','transplant')
            and c->>'facet'='crop' and c->'after'=planting
            and (p.id::text=t.ground_work#>>'{anchor,taskId}' or
                 (t.ground_work#>>'{anchor,taskId}' is null and p.completed_date>=coalesce(t.completed_date,t.planned_date))))
    ) then raise exception 'This area already has preparation for its planting' using errcode='P4513'; end if;

    application := nullif(preparation->'application','null'::jsonb);
    work := jsonb_build_object('id',preparation->>'id','type','prepare_ground','phase','bed_preparation',
      'title',btrim(item->>'title'),'notes',btrim(coalesce(item->>'notes','')));
    if application is not null then
      if not public.myco_valid_ground_work(jsonb_build_array(work||application||'{"type":"apply_product"}'),true) then
        raise exception 'Check the preparation dose' using errcode='22023';
      end if;
      work := work||jsonb_build_object('application',jsonb_build_object('productId',application->'productId','dose',application->'dose'));
    end if;
  else
    select value into work from jsonb_array_elements(case when area is null then bed#>'{areaPlan,groundWork}' else area->'groundWork' end)
      where value->>'id'=item->>'groundWorkId';
    if work is null or work->>'type' is distinct from item->>'activityType' then
      raise exception 'Review the saved application or preparation' using errcode='40001';
    end if;
    if work->>'type'='apply_product' then application := work; end if;
  end if;
  bounds := public.myco_ground_footprint(bed,area);
  if application is not null then
    if area->>'kind' not in ('rows','broadcast') then raise exception 'Choose an intended planting area' using errcode='22023'; end if;
    select * into product from public.products where id=(application->>'productId')::uuid and not archived for share;
    if product.id is null then raise exception 'Choose an active product' using errcode='P4520'; end if;
    amount := (application#>>'{dose,amount}')::numeric;
    if application#>>'{dose,basis}'='area' then
      amount := amount*(bounds->>'widthCm')::numeric*(bounds->>'lengthCm')::numeric/10000;
    end if;
    if amount<=0 or amount>9007199254740991 then raise exception 'Check the application amount' using errcode='22023'; end if;
  end if;
  anchor := item->'groundAnchor';
  if anchor is not null then
    if coalesce((anchor->>'date')::date between date '0001-01-01' and date '9999-12-31',false) is not true then
      raise exception 'Choose a valid planting date' using errcode='22023';
    end if;
    if anchor->>'taskId' is not null or anchor->>'batch'='true' then
      select t.* into anchor_task from public.garden_tasks t where t.garden_id=myco_frozen_ground_work.garden_id
        and t.activity_type in ('planting','transplant') and t.status in ('planned','completed')
        and t.bed_id=item->>'bedId' and t.area_id is not distinct from item->>'areaId'
        and (case when anchor->>'taskId' is not null then t.id=(anchor->>'taskId')::uuid
          else t.id=any(ids) and t.planned_date=(anchor->>'date')::date end)
        and exists (select 1 from jsonb_array_elements(t.activity_changes) c where c->>'facet'='crop' and c->'after'<>'null'::jsonb and (planting is null or c->'after'=planting))
        order by t.task_order desc limit 1;
      if anchor_task.id is null or (planting is not null and
        coalesce(anchor_task.completed_date,anchor_task.planned_date) is distinct from (anchor->>'date')::date) then
        raise exception 'Review the linked planting' using errcode='40001';
      end if;
      anchor := jsonb_build_object('taskId',anchor_task.id,'date',coalesce(anchor_task.completed_date,anchor_task.planned_date));
    else
      anchor := jsonb_build_object('date',(anchor->>'date')::date);
    end if;
  end if;
  return jsonb_strip_nulls(jsonb_build_object('work',work,'bounds',bounds,'product',
    case when product.id is not null then to_jsonb(product)-'updated_at' end,'total',amount,'anchor',anchor))
    || case when planting is null then '{}'::jsonb else jsonb_build_object('planting',planting) end;
end; $$;

revoke all on function public.myco_frozen_ground_work(jsonb,jsonb,uuid,uuid[],uuid,jsonb) from public,anon,authenticated;

create or replace function public.schedule_garden_draft_activities(p_garden_id uuid, p_draft_id uuid, p_version bigint,
  p_today date, p_base_id uuid, p_base_version bigint, p_request_id uuid, p_rows jsonb)
returns setof public.garden_tasks language plpgsql security definer set search_path='' as $$
declare
  garden public.gardens; latest public.garden_layout_events; receipt public.garden_activity_batches;
  base jsonb; target jsonb; raw_draft jsonb; payload jsonb; item jsonb; changes jsonb; seedbed jsonb;
  bed jsonb; area_number integer; bed_id text; area_id text; activity text; planned date;
  ids uuid[] := '{}'; task_id uuid;
  cut jsonb; sowing public.garden_tasks; material jsonb; target_area jsonb; next_crop_date date;
  is_green_manure_sowing boolean; frozen_work jsonb;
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
    frozen_work := null;
    if activity in ('apply_product','prepare_ground') then
      frozen_work := public.myco_frozen_ground_work(raw_draft,item,garden.id,ids,p_draft_id,base);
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
      changes := public.myco_draft_activity_changes(base,target,activity,bed_id,area_id);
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
    elsif seedbed is not null then
      raise exception 'Choose a seedbed activity for seedling quantities' using errcode='22023';
    end if;
    if activity='layout' and changes='[]' then raise exception 'Choose a layout change' using errcode='22023'; end if;
    if activity='layout' and not public.myco_activity_layout_fits(base,changes) then
      raise exception 'Schedule the affected layout changes together or review the draft geometry' using errcode='P4511';
    end if;
    if exists (
      select 1 from public.garden_tasks t where t.garden_id=garden.id and t.status='planned' and
        ((changes<>'[]' and exists (select 1 from jsonb_array_elements(changes) c
          cross join lateral jsonb_array_elements(t.activity_changes) pending
          where (c->>'facet'=pending->>'facet' or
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

create or replace function public.complete_garden_ground_work(p_garden_id uuid,p_task_id uuid,p_expected_version bigint,
  p_request_id uuid,p_completed_date date,p_notes text,p_confirmed boolean,p_actual numeric default null)
returns public.garden_tasks language plpgsql security definer set search_path='' as $$
declare garden public.gardens; task public.garden_tasks; scene jsonb; bed jsonb; area jsonb; payload jsonb;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_request_id is null or p_expected_version is null or p_completed_date is null
    or p_completed_date not between date '0001-01-01' and date '9999-12-31'
    or length(coalesce(p_notes,''))>2000 or p_confirmed is distinct from true then
    raise exception 'Review and confirm the completed work' using errcode='22023';
  end if;
  select * into task from public.garden_tasks where garden_id=garden.id and id=p_task_id for update;
  if not found or task.ground_work is null then raise exception 'Activity unavailable' using errcode='P0002'; end if;
  payload := jsonb_build_array('complete-ground-work',p_completed_date,btrim(coalesce(p_notes,'')),p_actual);
  if task.last_request_id=p_request_id and task.last_request_actor=(select auth.uid()) then
    if task.last_request_payload=payload and task.status='completed' then return task; end if;
    raise exception 'Request already used' using errcode='22023';
  end if;
  if task.version<>p_expected_version or task.status<>'planned' then
    raise exception 'Activity changed; review again' using errcode='40001';
  end if;
  if task.ground_work ? 'product' then
    if p_actual is null or p_actual<=0 or p_actual>9007199254740991 then
      raise exception 'Check the amount applied' using errcode='22023';
    end if;
    select coalesce(display_snapshot,snapshot) into scene from public.garden_layout_events where garden_id=garden.id
      and event_date<=p_completed_date and deleted_at is null order by event_date desc,event_order desc limit 1;
    bed := public.myco_activity_bed(scene,task.bed_id);
    select value into area from jsonb_array_elements(public.myco_activity_areas(bed)) where value->>'id'=task.area_id;
    if area is null or public.myco_ground_footprint(bed,area) is distinct from task.ground_work->'bounds' then
      raise exception 'Record the scheduled footprint or replan the application' using errcode='P4521';
    end if;
  elsif p_actual is not null then raise exception 'Preparation has no product amount' using errcode='22023';
  end if;
  update public.garden_tasks set status='completed',completed_date=p_completed_date,completed_notes=btrim(coalesce(p_notes,'')),
    actual_product_amount=p_actual,version=version+1,updated_at=clock_timestamp(),
    last_request_id=p_request_id,last_request_actor=(select auth.uid()),last_request_payload=payload
  where id=task.id returning * into task;
  return task;
end; $$;
revoke all on function public.complete_garden_ground_work(uuid,uuid,bigint,uuid,date,text,boolean,numeric) from public,anon,authenticated;
grant execute on function public.complete_garden_ground_work(uuid,uuid,bigint,uuid,date,text,boolean,numeric) to authenticated;

notify pgrst, 'reload schema';
commit;
