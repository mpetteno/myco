-- Drafts: named plans of a garden.
--
-- A draft holds the garden someone wants to reach, as one layout document. It
-- is edited freely, then turned into scheduled activities or recorded as done.
-- Closing a draft freezes it once its work is complete.

create table public.garden_drafts (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 120),
  document jsonb not null,
  -- Counts saves of the title and document; activities remember the version they were scheduled from.
  version bigint not null default 1 check (version > 0),
  closed_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_request_id uuid not null,
  last_request_actor uuid references auth.users(id) on delete set null,
  last_request_hash text not null
);
create index garden_drafts_garden_idx on public.garden_drafts(garden_id, created_at, id);

alter table public.garden_drafts enable row level security;
create policy garden_drafts_read on public.garden_drafts for select to authenticated
  using (garden_id = any (array(select private.my_garden_ids())));
grant select on public.garden_drafts to authenticated;

create function private.guard_closed_draft() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.closed_at is not null then
    raise exception 'Reopen this draft before editing' using errcode = 'P4524';
  end if;
  return new;
end;
$$;
create trigger garden_drafts_guard_closed before update of title, document on public.garden_drafts
for each row execute function private.guard_closed_draft();

-- The document is checked when it is written. Closing, reopening or deleting the
-- draft leaves it alone, so a stricter check later cannot lock an older draft.
-- Named to fire after the closed-draft guard.
create function private.check_draft_document() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not private.valid_scene(new.document)
    or (new.document ? 'seedbed' and not (private.valid_draft_seedbed(new.document->'seedbed')
      and private.seedbed_links_current(new.document))) then
    raise exception 'Check the garden layout' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger garden_drafts_valid_document before insert or update of document on public.garden_drafts
for each row execute function private.check_draft_document();

-- ---------------------------------------------------------------------------
-- Planner rows
-- ---------------------------------------------------------------------------

-- Whether a value is a calendar day written YYYY-MM-DD, from year 1.
create function private.valid_day(p_value jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare day text := p_value #>> '{}'; year integer; month integer;
begin
  if jsonb_typeof(p_value) is distinct from 'string' or day !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return false; end if;
  year := substr(day, 1, 4)::integer;
  month := substr(day, 6, 2)::integer;
  return year >= 1 and month between 1 and 12 and substr(day, 9, 2)::integer
    between 1 and extract(day from make_date(year, month, 1) + interval '1 month - 1 day');
end; $$;

-- Whether a value is absent, or text of at most `p_max` characters.
create function private.optional_text(p_row jsonb, p_key text, p_max integer) returns boolean
language sql immutable set search_path = '' as $$
  select not p_row ? p_key or (jsonb_typeof(p_row->p_key) = 'string' and length(p_row->>p_key) <= p_max)
$$;

-- The planner's rows of a draft before they are scheduled, as the planner
-- keeps them: at most 500 rows and 5 MB, with the schedule's types and field
-- limits (`schedule_activities`). Unlike a scheduled row, the date and title
-- may still be empty, and a transplant may have no positions yet. A row
-- answering a proposal names it by `activityKey`, the proposal written out,
-- which only the size of the list bounds.
create function private.valid_draft_activities(p_activities jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  item jsonb; batch jsonb; line jsonb; source jsonb; manure jsonb; cut jsonb; kind text; ids text[] := '{}';
begin
  if jsonb_typeof(p_activities) is distinct from 'array' or jsonb_array_length(p_activities) > 500
    or octet_length(p_activities::text) > 5000000 then return false; end if;
  for item in select value from jsonb_array_elements(p_activities) loop
    kind := item->>'activityType';
    if jsonb_typeof(item) is distinct from 'object'
      or item - array['id', 'activityType', 'activityKey', 'bedId', 'areaId', 'plannedDate', 'title', 'notes',
        'workRecap', 'workItems', 'transplantCropKey', 'transplantBatch', 'sowingBatchId', 'sowingPlan',
        'greenManureDraft', 'greenManureCut'] <> '{}'::jsonb
      or jsonb_typeof(item->'id') is distinct from 'string' or length(btrim(item->>'id')) not between 1 and 128
      or item->>'id' = any(ids)
      or kind is null or kind not in ('layout', 'planting', 'mulch', 'care', 'harvest', 'other', 'seedbed_sowing', 'transplant')
      or jsonb_typeof(item->'bedId') is distinct from 'string' or length(item->>'bedId') > 128
      or not private.optional_text(item, 'areaId', 128)
      or jsonb_typeof(item->'plannedDate') is distinct from 'string'
      or (item->>'plannedDate' <> '' and not private.valid_day(item->'plannedDate'))
      or jsonb_typeof(item->'title') is distinct from 'string' or length(btrim(item->>'title')) > 120
      or jsonb_typeof(item->'notes') is distinct from 'string' or length(item->>'notes') > 2000
      or not private.optional_text(item, 'workRecap', 4000)
      or (item ? 'workItems' and not private.valid_work_items(item->'workItems'))
      or (item ? 'activityKey' and (jsonb_typeof(item->'activityKey') is distinct from 'string' or item->>'activityKey' = ''))
      or (item ? 'transplantCropKey' and (kind <> 'transplant' or jsonb_typeof(item->'transplantCropKey') is distinct from 'string'
        or length(item->>'transplantCropKey') not between 1 and 257))
      or (item ? 'sowingPlan') <> (item ? 'sowingBatchId')
      or (item ? 'sowingBatchId' and (kind <> 'seedbed_sowing' or jsonb_typeof(item->'sowingBatchId') is distinct from 'string'
        or length(btrim(item->>'sowingBatchId')) not between 1 and 128
        or jsonb_typeof(item->'sowingPlan') is distinct from 'array' or jsonb_array_length(item->'sowingPlan') <> 1)) then
      return false;
    end if;
    ids := array_append(ids, item->>'id');

    -- A transplant batch: positions of the crop, distinct, and how many
    -- seedlings of them come from the seedbed.
    batch := item->'transplantBatch';
    if batch is not null and (kind <> 'transplant' or jsonb_typeof(batch) is distinct from 'object'
      or batch - array['cropKey', 'source', 'positions', 'seedbedCount', 'sowingBatchId'] <> '{}'::jsonb
      or jsonb_typeof(batch->'cropKey') is distinct from 'string' or length(batch->>'cropKey') not between 1 and 257
      or coalesce(batch->>'source', '') not in ('seedbed', 'external')
      or jsonb_typeof(batch->'positions') is distinct from 'array' or jsonb_array_length(batch->'positions') > 20000
      or exists (select 1 from jsonb_array_elements(batch->'positions') p
        where jsonb_typeof(p) is distinct from 'string' or p #>> '{}' !~ '^[0-9]{1,5}:[0-7]:[0-9]{1,5}$')
      or (select count(distinct value) from jsonb_array_elements(batch->'positions')) <> jsonb_array_length(batch->'positions')
      or jsonb_typeof(batch->'seedbedCount') is distinct from 'number'
      or (batch->>'seedbedCount')::numeric <> trunc((batch->>'seedbedCount')::numeric)
      or (batch->>'seedbedCount')::numeric not between 0 and jsonb_array_length(batch->'positions')
      or (batch ? 'sowingBatchId' and (jsonb_typeof(batch->'sowingBatchId') is distinct from 'string'
        or length(batch->>'sowingBatchId') not between 1 and 128))) then
      return false;
    end if;

    -- The one seedbed line of a sowing batch.
    line := item#>'{sowingPlan,0}';
    if line is not null and (not private.valid_crop_identity(line->'crop')
      or jsonb_typeof(line->'planned') is distinct from 'number' or (line->>'planned')::numeric <> trunc((line->>'planned')::numeric)
      or (line->>'planned')::numeric not between 1 and 2147483647
      or jsonb_typeof(line->'buffer') is distinct from 'number' or (line->>'buffer')::numeric <> trunc((line->>'buffer')::numeric)
      or (line->>'buffer')::numeric not between 0 and 2147483647
      or jsonb_typeof(line->'sources') is distinct from 'array') then
      return false;
    end if;
    for source in select value from jsonb_array_elements(coalesce(line->'sources', '[]')) loop
      if jsonb_typeof(source->'bedId') is distinct from 'string' or length(source->>'bedId') > 128
        or jsonb_typeof(source->'areaId') is distinct from 'string' or length(source->>'areaId') > 128
        or jsonb_typeof(source->'bedName') is distinct from 'string' or length(source->>'bedName') > 100
        or jsonb_typeof(source->'areaNumber') is distinct from 'number'
        or jsonb_typeof(source->'count') is distinct from 'number'
        or (source->>'count')::numeric <> trunc((source->>'count')::numeric)
        or (source->>'count')::numeric not between 0 and 2147483647 then
        return false;
      end if;
    end loop;

    -- Green manure: the sowing with its cut still to schedule, or the cut of a sowing.
    manure := item->'greenManureDraft';
    if manure is not null and (jsonb_typeof(manure) is distinct from 'object'
      or manure - array['profile', 'cutDate', 'nextCropDate', 'cutDetails'] <> '{}'::jsonb
      or coalesce(manure->>'profile', '') not in ('autumn', 'spring')
      or jsonb_typeof(manure->'cutDate') is distinct from 'string'
      or (manure->>'cutDate' <> '' and not private.valid_day(manure->'cutDate'))
      or (manure ? 'nextCropDate' and not private.valid_day(manure->'nextCropDate'))
      or (manure ? 'cutDetails' and (jsonb_typeof(manure->'cutDetails') is distinct from 'object'
        or (manure->'cutDetails') - array['title', 'notes', 'workRecap', 'workItems'] <> '{}'::jsonb
        or jsonb_typeof(manure#>'{cutDetails,title}') is distinct from 'string' or length(btrim(manure#>>'{cutDetails,title}')) > 120
        or jsonb_typeof(manure#>'{cutDetails,notes}') is distinct from 'string' or length(manure#>>'{cutDetails,notes}') > 2000
        or not private.optional_text(manure->'cutDetails', 'workRecap', 4000)
        or ((manure->'cutDetails') ? 'workItems' and not private.valid_work_items(manure#>'{cutDetails,workItems}'))))) then
      return false;
    end if;
    cut := item->'greenManureCut';
    if cut is not null and (jsonb_typeof(cut) is distinct from 'object'
      or cut - array['profile', 'sowingId', 'nextCropDate'] <> '{}'::jsonb
      or coalesce(cut->>'profile', '') not in ('autumn', 'spring')
      or jsonb_typeof(cut->'sowingId') is distinct from 'string' or length(btrim(cut->>'sowingId')) not between 1 and 128
      or (cut ? 'nextCropDate' and not private.valid_day(cut->'nextCropDate'))) then
      return false;
    end if;
  end loop;
  return true;
end; $$;

-- The planner's rows of a draft that are not scheduled yet: one list per
-- draft, which every member of the garden sees and edits. Recording the whole
-- draft empties it.
create table public.garden_draft_activities (
  draft_id uuid primary key references public.garden_drafts(id) on delete cascade,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  activities jsonb not null constraint garden_draft_activities_valid check (private.valid_draft_activities(activities)),
  -- Counts saves of the list, so a save made from an older copy is refused.
  version bigint not null default 1 check (version > 0),
  last_request_id uuid not null,
  last_request_actor uuid references auth.users(id) on delete set null,
  last_request_hash text not null
);
create index garden_draft_activities_garden_idx on public.garden_draft_activities(garden_id);

alter table public.garden_draft_activities enable row level security;
create policy garden_draft_activities_read on public.garden_draft_activities for select to authenticated
  using (garden_id = any (array(select private.my_garden_ids())));
grant select on public.garden_draft_activities to authenticated;

-- A plant can stop being offered as living mulch. Layers that already exist
-- stay; a new layer needs a plant that is still eligible. `known_beds` are the
-- beds whose layers count as existing.
create function private.check_new_living_layers(known_beds jsonb, beds jsonb) returns void
language plpgsql stable set search_path = '' as $$
declare
  bed jsonb; layer jsonb; material jsonb; eligible boolean;
begin
  for bed in select jsonb_array_elements(beds) loop
    for layer in
      select l from jsonb_array_elements(private.bed_areas(bed)) a
        cross join lateral jsonb_array_elements(a->'mulch') l
    loop
      if exists (
        select 1 from jsonb_array_elements(known_beds) b
        cross join lateral jsonb_array_elements(private.bed_areas(b)) a
        cross join lateral jsonb_array_elements(a->'mulch') known
        where b->>'id' = bed->>'id' and known->>'id' = layer->>'id' and known->'material' = layer->'material'
      ) then continue; end if;
      material := layer->'material'; eligible := null;
      -- Only a crop or cultivar used as living mulch can stop being eligible.
      if coalesce(material->>'id', '') not like 'living:%' then continue; end if;
      if material->>'id' = 'living:crop:' || (material->>'cropId') and material->>'cultivarId' is null then
        select p.living_mulch_enabled into eligible from public.plant_types p where p.id::text = material->>'cropId';
      elsif material->>'id' = 'living:cultivar:' || (material->>'cultivarId') then
        select coalesce(c.living_mulch_enabled, p.living_mulch_enabled) into eligible
        from public.plant_cultivars c join public.plant_types p on p.id = c.plant_type_id
        where c.id::text = material->>'cultivarId' and p.id::text = material->>'cropId';
      end if;
      if eligible is distinct from true then
        raise exception 'This plant is no longer eligible for new living mulch layers' using errcode = '23514';
      end if;
    end loop;
  end loop;
end;
$$;

create function public.save_garden_draft(
  p_garden_id uuid, p_draft_id uuid, p_expected_version bigint, p_request_id uuid, p_title text, p_document jsonb
) returns public.garden_drafts
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; existing public.garden_drafts; result public.garden_drafts;
  request_hash text; recorded_beds jsonb;
begin
  garden := private.lock_garden(p_garden_id);
  -- The table's trigger checks the document itself.
  if p_draft_id is null or p_request_id is null or p_title is null or length(btrim(p_title)) not between 1 and 120
    or jsonb_typeof(p_document) is distinct from 'object' then
    raise exception 'Check draft title and garden layout' using errcode = '22023';
  end if;
  request_hash := private.request_hash(jsonb_build_array(btrim(p_title), p_document));
  select * into existing from public.garden_drafts where id = p_draft_id for update;
  if found then
    if existing.garden_id <> garden.id then raise exception 'Draft unavailable' using errcode = '42501'; end if;
    if private.replayed(p_request_id, request_hash, existing.last_request_id, existing.last_request_actor,
      existing.last_request_hash) then return existing; end if;
    if p_expected_version is null or existing.version <> p_expected_version then
      raise exception 'Draft changed; reload before saving' using errcode = '40001';
    end if;
  elsif p_expected_version is not null then
    raise exception 'Draft unavailable' using errcode = 'P0002';
  end if;

  if existing.id is not null then
    update public.garden_drafts set title = btrim(p_title), document = p_document,
      version = version + 1, updated_at = now(),
      last_request_id = p_request_id, last_request_actor = (select auth.uid()), last_request_hash = request_hash
    where id = existing.id returning * into result;
  else
    insert into public.garden_drafts(id, garden_id, title, document, created_by,
      last_request_id, last_request_actor, last_request_hash)
    values (p_draft_id, garden.id, btrim(p_title), p_document, (select auth.uid()),
      p_request_id, (select auth.uid()), request_hash) returning * into result;
  end if;

  -- Layers of the saved draft and of the garden as last recorded are not new.
  -- Checked after the write, which has refused a malformed document.
  select r.scene->'beds' into recorded_beds from public.garden_records r
    where r.garden_id = garden.id and r.deleted_at is null
    order by r.record_date desc, r.record_order desc limit 1;
  perform private.check_new_living_layers(
    coalesce(existing.document->'beds', '[]'::jsonb) || coalesce(recorded_beds, '[]'::jsonb), p_document->'beds');
  return result;
end;
$$;

create function public.delete_garden_draft(p_garden_id uuid, p_draft_id uuid, p_expected_version bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; draft public.garden_drafts;
begin
  garden := private.lock_garden(p_garden_id);
  if p_draft_id is null or p_expected_version is null or p_expected_version < 1 then
    raise exception 'Choose a saved draft' using errcode = '22023';
  end if;
  select * into draft from public.garden_drafts where id = p_draft_id for update;
  -- Already gone: a retry after a lost response succeeds.
  if not found then return; end if;
  if draft.garden_id <> garden.id then raise exception 'Draft unavailable' using errcode = '42501'; end if;
  if draft.version <> p_expected_version then raise exception 'Draft changed; review again' using errcode = '40001'; end if;
  delete from public.garden_drafts where id = draft.id;
end;
$$;

-- Closes a draft whose activities are all done, or reopens it, at the version
-- the caller loaded. Closing leaves `version` alone: plans and records refer to it.
create function public.set_garden_draft_closed(
  p_garden_id uuid, p_draft_id uuid, p_expected_version bigint, p_closed boolean
) returns public.garden_drafts
language plpgsql security definer set search_path = '' as $$
declare draft public.garden_drafts;
begin
  -- The garden lock also serializes scheduling, completion, cancellation and draft edits.
  perform private.lock_garden(p_garden_id);
  if p_draft_id is null or p_expected_version is null or p_closed is null then
    raise exception 'Choose a saved draft' using errcode = '22023';
  end if;
  select * into draft from public.garden_drafts
    where id = p_draft_id and garden_id = p_garden_id for update;
  if not found then raise exception 'Draft unavailable' using errcode = 'P0002'; end if;
  if (draft.closed_at is not null) = p_closed then return draft; end if;
  if draft.version <> p_expected_version then
    raise exception 'Draft changed; reload before changing its status' using errcode = '40001';
  end if;
  if p_closed and (
    exists (select 1 from public.garden_activities where garden_id = p_garden_id and source_draft_id = p_draft_id and status = 'planned')
    or not exists (select 1 from public.garden_activities where garden_id = p_garden_id and source_draft_id = p_draft_id and status = 'completed')
  ) then
    raise exception 'Complete the draft activities before closing' using errcode = 'P4523';
  end if;
  -- Keep the content revision used by existing plans and history.
  update public.garden_drafts
    set closed_at = case when p_closed then now() end, updated_at = now()
    where id = draft.id returning * into draft;
  return draft;
end; $$;

-- The account email of each current member, owner included, who created a
-- draft in a garden, for members of that garden. Not a profile name: each user
-- writes their own, so one could take another member's. A creator who left is
-- not listed, and the app names them "Former member".
create function public.list_garden_draft_creators(p_garden_id uuid) returns table(user_id uuid, display_label text)
language sql stable security definer set search_path = '' as $$
  select u.id, u.email::text
  from auth.users u
  join public.gardens g on g.id = p_garden_id
  where (select auth.uid()) is not null
    and g.id = any (array(select private.my_garden_ids()))
    and (g.owner_id = u.id or exists (
      select 1 from public.garden_members m where m.garden_id = g.id and m.user_id = u.id
    ))
    and exists (
      select 1 from public.garden_drafts d where d.garden_id = g.id and d.created_by = u.id
    )
$$;

-- The scene a draft describes, for planning and recording: without its
-- seedbed and composters. Checks that the draft is open and that
-- the caller saw its current version.
create function private.draft_scene(garden public.gardens, p_draft_id uuid, p_version bigint) returns jsonb
language plpgsql set search_path = '' as $$
declare
  draft public.garden_drafts;
begin
  if p_draft_id is null or p_version is null or p_version < 1 then
    raise exception 'Review a saved draft' using errcode = '22023';
  end if;
  select * into draft from public.garden_drafts where id = p_draft_id and garden_id = garden.id for share;
  if not found then raise exception 'Draft unavailable' using errcode = 'P0002'; end if;
  if draft.closed_at is not null then raise exception 'Reopen this draft before using it' using errcode = 'P4524'; end if;
  if draft.version <> p_version then raise exception 'Draft changed; review again' using errcode = '40001'; end if;
  return draft.document - array['seedbed', 'composters'];
end;
$$;

grant execute on function
  public.save_garden_draft(uuid, uuid, bigint, uuid, text, jsonb),
  public.delete_garden_draft(uuid, uuid, bigint),
  public.set_garden_draft_closed(uuid, uuid, bigint, boolean),
  public.list_garden_draft_creators(uuid)
to authenticated;
