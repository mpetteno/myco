-- Drafts: named plans of a garden.
--
-- A draft holds the garden someone wants to reach, as one layout document. It
-- is edited freely, then turned into scheduled activities or recorded as done.
-- Closing a draft freezes it once its work is complete.
begin;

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
  last_request_hash text not null,
  constraint garden_drafts_document_check check (private.valid_scene(document)),
  constraint garden_drafts_valid_seedbed check (not (document ? 'seedbed') or private.valid_draft_seedbed(document->'seedbed')),
  constraint garden_drafts_valid_ground_work check (private.valid_draft_ground_work(document))
);
create index garden_drafts_garden_idx on public.garden_drafts(garden_id, created_at, id);

alter table public.garden_drafts enable row level security;
create policy garden_drafts_read on public.garden_drafts for select to authenticated
  using (exists (select 1 from public.gardens g where g.id = garden_id));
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
      if material->>'id' like 'living:%' then
        -- A crop used directly as living mulch.
        if material->>'id' = 'living:crop:' || (material->>'plantTypeId') and material->>'cultivarId' is null then
          select p.living_mulch_enabled into eligible from public.plant_types p where p.id::text = material->>'plantTypeId';
        elsif material->>'id' = 'living:cultivar:' || (material->>'cultivarId') then
          select coalesce(c.living_mulch_enabled, p.living_mulch_enabled) into eligible
          from public.plant_cultivars c join public.plant_types p on p.id = c.plant_type_id
          where c.id::text = material->>'cultivarId' and p.id::text = material->>'plantTypeId';
        end if;
        if eligible is distinct from true then
          raise exception 'This plant is no longer eligible for new living mulch layers' using errcode = '23514';
        end if;
      else
        -- A catalogue material of the living category.
        select coalesce(c.living_mulch_enabled, p.living_mulch_enabled, false) into eligible
        from public.mulch_types m
        join public.mulch_categories category on category.id = m.category_id and category.code = 'living'
        join public.plant_types p on p.id = m.plant_type_id
        left join public.plant_cultivars c on c.id = m.cultivar_id
        where m.id::text = material->>'id';
        if eligible is false then
          raise exception 'This plant is no longer eligible for new living mulch layers' using errcode = '23514';
        end if;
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
  if p_draft_id is null or p_request_id is null or p_title is null or length(btrim(p_title)) not between 1 and 120
    or not private.valid_scene(p_document)
    or (p_document ? 'seedbed' and not private.valid_draft_seedbed(p_document->'seedbed')) then
    raise exception 'Check draft title and garden layout' using errcode = '22023';
  end if;
  request_hash := private.request_hash(jsonb_build_array(btrim(p_title), p_document));
  select * into existing from public.garden_drafts where id = p_draft_id for update;
  if found then
    if existing.garden_id <> garden.id then raise exception 'Draft unavailable' using errcode = '42501'; end if;
    if existing.last_request_id = p_request_id and existing.last_request_actor = (select auth.uid()) then
      if existing.last_request_hash = request_hash then return existing; end if;
      raise exception 'Request already used' using errcode = '22023';
    end if;
    if p_expected_version is null or existing.version <> p_expected_version then
      raise exception 'Draft changed; reload before saving' using errcode = '40001';
    end if;
  elsif p_expected_version is not null then
    raise exception 'Draft unavailable' using errcode = 'P0002';
  end if;

  -- Layers of the saved draft and of the garden as last recorded are not new.
  select r.scene->'beds' into recorded_beds from public.garden_records r
    where r.garden_id = garden.id and r.deleted_at is null
    order by r.record_date desc, r.record_order desc limit 1;
  perform private.check_new_living_layers(
    coalesce(existing.document->'beds', '[]'::jsonb) || coalesce(recorded_beds, '[]'::jsonb), p_document->'beds');

  if existing.id is not null then
    update public.garden_drafts set title = btrim(p_title), document = p_document,
      version = version + 1, updated_at = clock_timestamp(),
      last_request_id = p_request_id, last_request_actor = (select auth.uid()), last_request_hash = request_hash
    where id = existing.id returning * into result;
  else
    insert into public.garden_drafts(id, garden_id, title, document, created_by,
      last_request_id, last_request_actor, last_request_hash)
    values (p_draft_id, garden.id, btrim(p_title), p_document, (select auth.uid()),
      p_request_id, (select auth.uid()), request_hash) returning * into result;
  end if;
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

-- Closes a draft whose activities are all done, or reopens it. Closing does
-- not change `version`, which plans and records refer to, so the caller passes
-- `updated_at` to detect a concurrent change.
create function public.set_garden_draft_closed(p_garden_id uuid, p_draft_id uuid, p_expected_updated_at timestamp with time zone, p_closed boolean) returns public.garden_drafts
language plpgsql security definer set search_path = '' as $$
declare draft public.garden_drafts;
begin
  -- The garden lock also serializes scheduling, completion, cancellation and draft edits.
  perform private.lock_garden(p_garden_id);
  if p_draft_id is null or p_expected_updated_at is null or p_closed is null then
    raise exception 'Choose a saved draft' using errcode = '22023';
  end if;
  select * into draft from public.garden_drafts
    where id = p_draft_id and garden_id = p_garden_id for update;
  if not found then raise exception 'Draft unavailable' using errcode = '42501'; end if;
  if (draft.closed_at is not null) = p_closed then return draft; end if;
  if draft.updated_at <> p_expected_updated_at then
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
    set closed_at = case when p_closed then statement_timestamp() end, updated_at = clock_timestamp()
    where id = draft.id returning * into draft;
  return draft;
end; $$;

-- Names of the people who created drafts in a garden, for members of that garden.
create function public.list_garden_draft_creators(p_garden_id uuid) returns table(user_id uuid, display_label text)
language sql stable security definer set search_path = '' as $$
  select u.id, coalesce(
    nullif(btrim(u.raw_user_meta_data->>'display_name'), ''),
    nullif(btrim(u.raw_user_meta_data->>'full_name'), ''),
    nullif(btrim(u.raw_user_meta_data->>'name'), ''),
    u.email::text
  )
  from auth.users u
  join public.gardens g on g.id = p_garden_id
  where (select auth.uid()) is not null
    and (g.owner_id = (select auth.uid()) or exists (
      select 1 from public.garden_members m where m.garden_id = g.id and m.user_id = (select auth.uid())
    ))
    and (g.owner_id = u.id or exists (
      select 1 from public.garden_members m where m.garden_id = g.id and m.user_id = u.id
    ))
    and exists (
      select 1 from public.garden_drafts d where d.garden_id = g.id and d.created_by = u.id
    )
$$;

-- The scene a draft describes, for planning and recording: without its
-- seedbed, ground work and composters. Checks that the draft is open and that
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
  if not found then raise exception 'Draft unavailable' using errcode = '42501'; end if;
  if draft.closed_at is not null then raise exception 'Reopen this draft before using it' using errcode = 'P4524'; end if;
  if draft.version <> p_version then raise exception 'Draft changed; review again' using errcode = '40001'; end if;
  return private.strip_ground_work(draft.document - array['seedbed', 'composters']);
end;
$$;

grant execute on function
  public.save_garden_draft(uuid, uuid, bigint, uuid, text, jsonb),
  public.delete_garden_draft(uuid, uuid, bigint),
  public.set_garden_draft_closed(uuid, uuid, timestamptz, boolean),
  public.list_garden_draft_creators(uuid)
to authenticated;

commit;
