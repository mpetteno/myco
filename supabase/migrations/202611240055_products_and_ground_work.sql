begin;

create table public.product_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check(length(btrim(name)) between 1 and 100),
  italian_name text check(length(btrim(italian_name)) between 1 and 100),
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);
create unique index product_categories_name on public.product_categories(lower(btrim(name)));

create table public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.product_categories(id),
  name text not null check(length(btrim(name)) between 1 and 100),
  notes text not null default '' check(length(notes)<=2000),
  rate_amount numeric,
  rate_unit text,
  archived boolean not null default false,
  version bigint not null default 1,
  updated_at timestamptz not null default now(),
  check ((rate_amount is null and rate_unit is null) or
    (rate_amount is not null and rate_amount>0 and rate_amount<=9007199254740991
      and rate_unit is not null and rate_unit in ('g','kg','mL','L')))
);
create unique index products_name on public.products(lower(btrim(name)));

create table public.ground_work_rules (
  id uuid primary key default gen_random_uuid(),
  crop_id uuid references public.plant_types(id) on delete cascade,
  cultivar_id uuid,
  foreign key (cultivar_id,crop_id) references public.plant_cultivars(id,plant_type_id) on delete cascade,
  replaces_id uuid references public.ground_work_rules(id) on delete cascade,
  product_id uuid references public.products(id),
  category_id uuid references public.product_categories(id),
  title text not null check(length(btrim(title)) between 1 and 120),
  instructions text not null default '' check(length(instructions)<=2000),
  italian_title text check(length(btrim(italian_title)) between 1 and 120),
  italian_instructions text check(length(italian_instructions)<=2000),
  source_url text not null default '' check(length(source_url)<=1000 and (source_url='' or source_url ~ '^https?://')),
  stage text not null check(stage in ('before','at','after')),
  min_days integer,
  max_days integer,
  history_kind text check(history_kind in ('prior_crop','standing_cover','cover_cut','mulch','product','preparation')),
  history_crop_id uuid references public.plant_types(id) on delete cascade,
  history_family_id uuid references public.plant_families(id) on delete cascade,
  lookback_days integer check(lookback_days between 1 and 36500),
  preparation text not null default '' check(length(preparation)<=2000),
  archived boolean not null default false,
  version bigint not null default 1,
  updated_at timestamptz not null default now(),
  check (cultivar_id is null or crop_id is not null),
  check (replaces_id is null or cultivar_id is not null),
  check (crop_id is not null or history_kind is not null),
  check (num_nonnulls(history_crop_id,history_family_id)<=1),
  check ((history_crop_id is null and history_family_id is null) or history_kind is not distinct from 'prior_crop'),
  check (lookback_days is null or history_kind is not null),
  check (num_nonnulls(product_id,category_id)<=1),
  check ((min_days is null and max_days is null) or
    (stage<>'at' and min_days is not null and max_days is not null and min_days between 1 and 36500 and max_days between min_days and 36500))
);
create unique index ground_rule_cultivar_override on public.ground_work_rules(cultivar_id,replaces_id)
  where replaces_id is not null and not archived;

do $catalogue$
declare table_name text;
begin
  foreach table_name in array array['product_categories','products','ground_work_rules'] loop
    execute format('alter table public.%I enable row level security',table_name);
    execute format('revoke all on public.%I from public, anon, authenticated',table_name);
    execute format('grant select on public.%I to authenticated',table_name);
    execute format('create policy catalogue_read on public.%I for select to authenticated using (true)',table_name);
    execute format('create policy catalogue_insert on public.%I for insert to authenticated with check
      (exists(select 1 from public.catalogue_administrators where user_id=(select auth.uid())))',table_name);
    execute format('create policy catalogue_update on public.%I for update to authenticated using
      (exists(select 1 from public.catalogue_administrators where user_id=(select auth.uid()))) with check
      (exists(select 1 from public.catalogue_administrators where user_id=(select auth.uid())))',table_name);
    execute format('create trigger catalogue_version before update on public.%I
      for each row execute function public.myco_version_catalogue_entry()',table_name);
  end loop;
end $catalogue$;

grant insert(name,italian_name),update(name,italian_name) on public.product_categories to authenticated;
grant insert(category_id,name,notes,rate_amount,rate_unit,archived),
  update(category_id,name,notes,rate_amount,rate_unit,archived) on public.products to authenticated;
grant insert(crop_id,cultivar_id,replaces_id,product_id,category_id,title,instructions,italian_title,italian_instructions,source_url,
  stage,min_days,max_days,history_kind,history_crop_id,history_family_id,lookback_days,preparation,archived),
  update(crop_id,cultivar_id,replaces_id,product_id,category_id,title,instructions,italian_title,italian_instructions,source_url,
  stage,min_days,max_days,history_kind,history_crop_id,history_family_id,lookback_days,preparation,archived) on public.ground_work_rules to authenticated;

create function public.myco_validate_ground_rule() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.replaces_id is not null and not exists (
    select 1 from public.ground_work_rules where id=new.replaces_id and crop_id=new.crop_id and cultivar_id is null
  ) then raise exception 'Choose a rule for this crop' using errcode='22023'; end if;
  return new;
end; $$;
create trigger ground_rule_owner before insert or update on public.ground_work_rules
  for each row execute function public.myco_validate_ground_rule();

insert into public.product_categories(name,italian_name) values ('Fertilizer','Fertilizzanti'),
  ('Manure','Letame'),('Compost','Compost'),('Soil amendment','Ammendanti'),('Crop care','Cura delle colture'),('Other','Altro');

with starters(crop,category,title,instructions,italian_title,italian_instructions,stage,source_url) as (values
  ('Tomato',null,'Check soil fertility','Review the soil test before deciding whether to fertilize.',
    'Controlla la fertilità del terreno','Consulta l’analisi del terreno prima di decidere se concimare.',
    'before','https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/growing-tomatoes'),
  ('Tomato','Fertilizer','Review feeding as fruit enlarges','Check feeding needs when the first fruit starts enlarging.',
    'Valuta la concimazione all’ingrossamento dei frutti','Controlla le esigenze di concimazione quando i primi frutti iniziano a ingrossarsi.',
    'after','https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/growing-tomatoes'),
  ('Head lettuce','Compost','Consider compost when preparing the ground','Check whether the soil needs an organic amendment before choosing a product.',
    'Valuta il compost durante la preparazione','Verifica se il terreno richiede un ammendante organico prima di scegliere un prodotto.',
    'before','https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/growing-lettuce-endive-and-radicchio')
), crops as (select name,(array_agg(id))[1] as id from public.plant_types group by name having count(*)=1)
insert into public.ground_work_rules(crop_id,category_id,title,instructions,italian_title,italian_instructions,stage,source_url)
select crops.id,c.id,s.title,s.instructions,s.italian_title,s.italian_instructions,s.stage,s.source_url
from starters s join crops on crops.name=s.crop left join public.product_categories c on c.name=s.category;

insert into public.ground_work_rules(title,instructions,italian_title,italian_instructions,stage,history_kind,source_url) values
  ('Check the standing cover crop','Check whether the cover crop still needs cutting before planting.',
   'Controlla il sovescio in piedi','Verifica se il sovescio deve ancora essere tagliato prima dell’impianto.',
   'before','standing_cover','https://extension.umn.edu/agriculture/specialty-crops/vegetable-farming/cover-crop-selection-for-vegetable-growers'),
  ('Check cover crop residue','Inspect the residue and confirm the ground is ready before planting.',
   'Controlla i residui del sovescio','Controlla i residui e verifica che il terreno sia pronto prima dell’impianto.',
   'before','cover_cut','https://extension.umn.edu/agriculture/specialty-crops/vegetable-farming/cover-crop-selection-for-vegetable-growers'),
  ('Check mulch before planting','Inspect the recorded mulch and decide whether to move it aside for planting.',
   'Controlla la pacciamatura prima dell’impianto','Controlla la pacciamatura registrata e valuta se spostarla per l’impianto.',
   'before','mulch','');

alter table public.garden_tasks
  add column ground_work jsonb,
  add column actual_product_amount numeric,
  drop constraint garden_tasks_activity_type_check,
  add constraint garden_tasks_activity_type_check check (activity_type in (
    'layout','planting','mulch','care','harvest','other','seedbed_sowing','transplant','seedbed_loss','seedbed_discard','apply_product','prepare_ground'
  )),
  add constraint garden_tasks_ground_work check (
    (ground_work is not null)=(activity_type in ('apply_product','prepare_ground'))
    and (ground_work is null or (bed_id is not null and activity_changes='[]'::jsonb
      and ground_work#>>'{work,type}' is not distinct from activity_type))
    and (activity_type<>'apply_product' or area_id is not null)
    and (actual_product_amount is not null)=(activity_type='apply_product' and status='completed')
    and (actual_product_amount is null or actual_product_amount>0 and actual_product_amount<=9007199254740991)
  );
grant select (ground_work,actual_product_amount) on public.garden_tasks to authenticated;
create unique index garden_tasks_active_ground_work on public.garden_tasks(garden_id,(ground_work#>>'{work,id}'))
  where ground_work is not null and status in ('planned','completed');

create function public.myco_valid_ground_work(rows jsonb, area boolean) returns boolean
language plpgsql immutable set search_path='' as $$
declare item jsonb; row_id uuid; ids uuid[] := '{}'; dose jsonb; amount numeric;
begin
  if rows is null then return true; end if;
  if jsonb_typeof(rows) is distinct from 'array' or jsonb_array_length(rows)>100 then return false; end if;
  for item in select value from jsonb_array_elements(rows) loop
    row_id := (item->>'id')::uuid;
    if row_id is null or row_id=any(ids)
      or jsonb_typeof(item->'title') is distinct from 'string' or length(btrim(item->>'title')) not between 1 and 120
      or jsonb_typeof(item->'notes') is distinct from 'string' or length(item->>'notes')>2000
      or coalesce(item->>'type','') not in ('apply_product','prepare_ground') then return false; end if;
    ids := array_append(ids,row_id);
    if item->>'type'='apply_product' then
      dose := item->'dose'; amount := (dose->>'amount')::numeric;
      if not area or (item->>'productId')::uuid is null or jsonb_typeof(dose->'amount') is distinct from 'number'
        or amount<=0 or amount>9007199254740991 or coalesce(dose->>'unit','') not in ('g','kg','mL','L')
        or coalesce(dose->>'basis','') not in ('fixed','area')
        or (item ? 'preparation' and (jsonb_typeof(item->'preparation') is distinct from 'string'
          or length(item->>'preparation')>2000)) then return false; end if;
    end if;
  end loop;
  return true;
exception when invalid_text_representation or numeric_value_out_of_range then return false;
end; $$;

create function public.myco_valid_draft_ground_work(document jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare bed jsonb; area jsonb; ids uuid[];
begin
  for bed in select value from jsonb_array_elements(document->'beds') loop
    if not public.myco_valid_ground_work(bed#>'{areaPlan,groundWork}',false) then return false; end if;
    for area in select value from jsonb_array_elements(bed#>'{areaPlan,areas}') loop
      if not public.myco_valid_ground_work(area->'groundWork',true) then return false; end if;
    end loop;
  end loop;
  select array_agg((job->>'id')::uuid) into ids from jsonb_array_elements(document->'beds') b
    cross join lateral (
      select value as job from jsonb_array_elements(b#>'{areaPlan,groundWork}')
      union all
      select j from jsonb_array_elements(b#>'{areaPlan,areas}') a cross join lateral jsonb_array_elements(a->'groundWork') j
    ) jobs;
  return coalesce(cardinality(ids),0)=(select count(distinct value) from unnest(ids) value);
end; $$;
alter table public.garden_drafts add constraint garden_drafts_valid_ground_work check (public.myco_valid_draft_ground_work(document));

create function public.myco_strip_ground_work(document jsonb) returns jsonb
language sql immutable set search_path='' as $$
  select case when jsonb_typeof(document->'beds')='array' then jsonb_set(document,'{beds}',coalesce((
    select jsonb_agg(case when jsonb_typeof(bed#>'{areaPlan,areas}')='array' then
      jsonb_set(bed #- '{areaPlan,groundWork}','{areaPlan,areas}',coalesce((
        select jsonb_agg(area-'groundWork' order by ai)
        from jsonb_array_elements(bed#>'{areaPlan,areas}') with ordinality as a(area,ai)
      ),'[]'::jsonb)) else bed end order by bi)
    from jsonb_array_elements(document->'beds') with ordinality as b(bed,bi)
  ),'[]'::jsonb)) else document end
$$;

create function public.myco_strip_recorded_ground_work() returns trigger
language plpgsql set search_path='' as $$
begin
  new.snapshot := public.myco_strip_ground_work(new.snapshot);
  new.display_snapshot := public.myco_strip_ground_work(new.display_snapshot);
  return new;
end; $$;
create trigger strip_recorded_ground_work before insert or update of snapshot,display_snapshot on public.garden_layout_events
  for each row execute function public.myco_strip_recorded_ground_work();

create function public.myco_ground_footprint(bed jsonb, area jsonb) returns jsonb
language sql immutable set search_path='' as $$
  select case when bed is null then null when area is null then public.myco_activity_bounds(bed)
    else jsonb_build_object('xCm',(bed->>'xCm')::bigint+(area->>'xCm')::bigint,
      'yCm',(bed->>'yCm')::bigint+(area->>'yCm')::bigint,'widthCm',area->'widthCm','lengthCm',area->'lengthCm') end
$$;

create function public.myco_frozen_ground_work(raw_draft jsonb, item jsonb, garden_id uuid, ids uuid[]) returns jsonb
language plpgsql set search_path='' as $$
declare bed jsonb; area jsonb; work jsonb; bounds jsonb; amount numeric; product public.products;
  anchor jsonb; anchor_task public.garden_tasks;
begin
  bed := public.myco_activity_bed(raw_draft,item->>'bedId');
  if item->>'areaId' is not null then
    select value into area from jsonb_array_elements(bed#>'{areaPlan,areas}') where value->>'id'=item->>'areaId';
    if area is null then raise exception 'Choose a saved area' using errcode='22023'; end if;
  end if;
  select value into work from jsonb_array_elements(case when area is null then bed#>'{areaPlan,groundWork}' else area->'groundWork' end)
    where value->>'id'=item->>'groundWorkId';
  if work is null or work->>'type' is distinct from item->>'activityType' then
    raise exception 'Review the saved application or preparation' using errcode='40001';
  end if;
  bounds := public.myco_ground_footprint(bed,area);
  if work->>'type'='apply_product' then
    if area->>'kind' not in ('rows','broadcast') then raise exception 'Choose an intended planting area' using errcode='22023'; end if;
    select * into product from public.products where id=(work->>'productId')::uuid and not archived for share;
    if product.id is null then raise exception 'Choose an active product' using errcode='P4520'; end if;
    amount := (work#>>'{dose,amount}')::numeric;
    if work#>>'{dose,basis}'='area' then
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
        and exists (select 1 from jsonb_array_elements(t.activity_changes) c where c->>'facet'='crop' and c->'after'<>'null'::jsonb)
        order by t.task_order desc limit 1;
      if anchor_task.id is null then raise exception 'Review the linked planting' using errcode='40001'; end if;
      anchor := jsonb_build_object('taskId',anchor_task.id,'date',coalesce(anchor_task.completed_date,anchor_task.planned_date));
    else
      anchor := jsonb_build_object('date',(anchor->>'date')::date);
    end if;
  end if;
  return jsonb_strip_nulls(jsonb_build_object('work',work,'bounds',bounds,'product',
    case when product.id is not null then to_jsonb(product)-'updated_at' end,'total',amount,'anchor',anchor));
end; $$;

revoke all on function public.myco_frozen_ground_work(jsonb,jsonb,uuid,uuid[]) from public,anon,authenticated;

create or replace function public.myco_draft_document(p_garden public.gardens,p_draft_id uuid,p_version bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare draft public.garden_drafts;
begin
  if p_version is null or p_version<1 then raise exception 'Review a saved draft' using errcode='22023'; end if;
  if p_draft_id is null then
    if p_garden.version<>p_version then raise exception 'Working draft changed; review again' using errcode='40001'; end if;
    return jsonb_build_object('name',p_garden.name,'dimensions',jsonb_build_object('widthCm',p_garden.width_cm,'lengthCm',p_garden.length_cm),'beds',p_garden.beds);
  end if;
  select * into draft from public.garden_drafts where id=p_draft_id and garden_id=p_garden.id for share;
  if not found then raise exception 'Draft unavailable' using errcode='42501'; end if;
  if draft.version<>p_version then raise exception 'Draft changed; review again' using errcode='40001'; end if;
  return public.myco_strip_ground_work(draft.document - 'seedbed');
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
    'proposals',proposals,'greenManurePlanning',true,'groundWorkPlanning',true,'related',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,
      'date',planned_date,'type',activity_type,'bedId',t.bed_id,'areaId',t.area_id,'changes',activity_changes,
      'seedbedPlan',seedbed_plan,'status',status,'sourceVersion',planned_source_version,
      'completedDate',completed_date,'groundWork',ground_work,'greenManureCut',green_manure_cut-'material') order by planned_date,task_order)
      from public.garden_tasks t where t.garden_id=garden.id and t.source_draft_id=p_draft_id
      and (t.status='planned' or (t.status='completed' and (
        t.ground_work is not null or t.activity_type in ('seedbed_sowing','planting','transplant') or t.green_manure_cut is not null or t.green_manure_sowing
      )) or (t.status='cancelled' and (t.ground_work is not null or t.green_manure_cut is not null or t.activity_type in ('planting','transplant'))))),'[]'));
end; $$;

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
      frozen_work := public.myco_frozen_ground_work(raw_draft,item,garden.id,ids);
      if exists (select 1 from public.garden_tasks t where t.garden_id=garden.id and t.status in ('planned','completed')
        and t.ground_work#>>'{work,id}'=frozen_work#>>'{work,id}') then
        raise exception 'This work already has a pending or completed activity' using errcode='P4513';
      end if;
    elsif item ? 'groundWorkId' or item ? 'groundAnchor' then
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

create or replace function public.myco_protect_draft_activity() returns trigger
language plpgsql set search_path='' as $$
declare linked_sowing_date date;
begin
  if old.status='planned' and (new.status='cancelled' or new.planned_date is distinct from old.planned_date)
    and exists (
      select 1 from public.garden_tasks cut where cut.status='planned' and cut.green_manure_cut->>'sowingId'=old.id::text
        and (new.status='cancelled' or cut.planned_date<new.planned_date)
    ) then
    if new.status='cancelled' then
      raise exception 'Cancel the linked cut first' using errcode='P4516';
    end if;
    raise exception 'The cut must follow sowing' using errcode='P4519';
  end if;
  if old.green_manure_cut is not null and new.status='planned' and new.planned_date is distinct from old.planned_date then
    select coalesce(completed_date,planned_date) into linked_sowing_date from public.garden_tasks
      where id=(old.green_manure_cut->>'sowingId')::uuid;
    if new.planned_date<linked_sowing_date then
      raise exception 'The cut must follow sowing' using errcode='P4519';
    end if;
  end if;
  if old.ground_work is not null and (
    new.ground_work is distinct from old.ground_work or
    (old.status='planned' and new.status='completed' and new.last_request_payload->>0 is distinct from 'complete-ground-work')
  ) then raise exception 'Use the ground work completion form' using errcode='22023'; end if;
  if old.activity_changes is not null and
    (new.activity_type is distinct from old.activity_type or new.bed_id is distinct from old.bed_id
      or new.area_id is distinct from old.area_id or new.planned_snapshot is distinct from old.planned_snapshot
      or new.green_manure_cut is distinct from old.green_manure_cut or new.green_manure_sowing is distinct from old.green_manure_sowing
      or new.seedbed_plan is distinct from old.seedbed_plan or new.activity_changes is distinct from old.activity_changes
      or new.last_request_payload->>0='plan-draft'
      or (old.status='planned' and new.status='completed' and
        new.last_request_payload->>0 not in ('complete-draft-activity','complete-seedbed','complete-ground-work'))) then
    raise exception 'Review this activity in the draft planner' using errcode='22023';
  end if;
  return new;
end; $$;

create or replace function public.revise_garden_draft_task(p_garden_id uuid,p_task_id uuid,p_expected_version bigint,p_request_id uuid,
  p_planned_date date,p_title text,p_notes text,p_activity_type text,p_work_recap text,p_work_items jsonb,p_cancel boolean)
returns public.garden_tasks language plpgsql security definer set search_path='' as $$
declare garden public.gardens; existing public.garden_tasks; result public.garden_tasks; payload jsonb;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_task_id is null or p_request_id is null or p_expected_version is null or p_expected_version<1 or p_cancel is null
    or p_planned_date is null or p_planned_date not between date '0001-01-01' and date '9999-12-31'
    or p_title is null or length(btrim(p_title)) not between 1 and 120 or length(coalesce(p_notes,''))>2000
    or p_activity_type is null or p_activity_type not in ('planting','mulch','care','harvest','other','seedbed_sowing','transplant','layout','apply_product','prepare_ground')
    or p_work_recap is null or length(p_work_recap)>4000 or not public.myco_valid_task_work(p_work_items) then raise exception 'Check planned activity details' using errcode='22023'; end if;
  payload := jsonb_build_array('revise-plan',p_planned_date,btrim(p_title),btrim(coalesce(p_notes,'')),p_activity_type,btrim(p_work_recap),p_work_items,p_cancel);
  select * into existing from public.garden_tasks where id=p_task_id and garden_id=garden.id for update;
  if not found then raise exception 'Plan unavailable' using errcode='42501'; end if;
  if existing.last_request_id=p_request_id and existing.last_request_actor=(select auth.uid()) then
    if existing.last_request_payload=payload then return existing; end if;
    raise exception 'Request already used' using errcode='22023';
  end if;
  if existing.version<>p_expected_version or existing.status<>'planned' then raise exception 'Plan changed; review again' using errcode='40001'; end if;
  if (existing.seedbed_plan is not null or p_activity_type in ('seedbed_sowing','transplant'))
    and existing.activity_type<>p_activity_type then
    raise exception 'Schedule a new seedbed activity from a draft' using errcode='P4502';
  end if;
  update public.garden_tasks set planned_date=p_planned_date,title=btrim(p_title),notes=btrim(coalesce(p_notes,'')),activity_type=p_activity_type,
    work_recap=btrim(p_work_recap),work_items=p_work_items,status=case when p_cancel then 'cancelled' else 'planned' end,
    version=version+1,updated_at=clock_timestamp(),last_request_id=p_request_id,last_request_actor=(select auth.uid()),last_request_payload=payload
    where id=existing.id returning * into result;
  return result;
end; $$;

create function public.complete_garden_ground_work(p_garden_id uuid,p_task_id uuid,p_expected_version bigint,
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
  if task.activity_type='apply_product' then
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
