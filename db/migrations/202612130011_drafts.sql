-- Drafts: named plans of a garden.
--
-- A draft holds the garden someone wants to reach, as one layout document. It
-- is edited freely, then turned into scheduled activities or recorded as done.
-- Closing a draft freezes it once its work is complete.
--
-- Its tables are in the garden_tables migration.

-- A save of the draft names its request. The new name of a bed names none, and
-- reaches a closed draft all the same (see the bed_names migration).
create function private.guard_closed_draft() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.closed_at is not null and (new.last_request_id is distinct from old.last_request_id
    or private.relabel_scene(new.document, null, null, '') is distinct from private.relabel_scene(old.document, null, null, '')) then
    raise exception 'Reopen this draft before editing' using errcode = 'P4524';
  end if;
  return new;
end;
$$;
create trigger garden_drafts_guard_closed before update of title, document on public.garden_drafts
for each row execute function private.guard_closed_draft();

-- The document is checked when it is written, and its areas are put in the order of the
-- drawing, which numbers them. Closing, reopening or deleting the
-- draft leaves it alone, and so does a new name for a bed, so a stricter check
-- later cannot lock an older draft. Named to fire after the closed-draft guard.
create function private.check_draft_document() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and private.only_bed_names_differ(new.document, old.document) then return new; end if;
  if not private.valid_scene(new.document)
    or (new.document ? 'seedbed' and not (private.valid_draft_seedbed(new.document->'seedbed')
      and private.seedbed_links_current(new.document))) then
    raise exception 'Check the garden layout' using errcode = '23514';
  end if;
  new.document := private.areas_in_place(new.document);
  return new;
end;
$$;
create trigger garden_drafts_valid_document before insert or update of document on public.garden_drafts
for each row execute function private.check_draft_document();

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
      material := layer->'material';
      -- Only a crop or cultivar used as living mulch can stop being eligible.
      if coalesce(material->>'id', '') not like 'living:%' then continue; end if;
      if material->>'id' = 'living:crop:' || (material->>'cropId') and material->>'cultivarId' is null then
        eligible := private.living_mulch_eligible(material->>'cropId', null);
      elsif material->>'id' = 'living:cultivar:' || (material->>'cultivarId') then
        eligible := private.living_mulch_eligible(material->>'cropId', material->>'cultivarId');
      else
        eligible := false;
      end if;
      if not eligible then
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
  if p_draft_id is null or p_request_id is null or p_title is null or not private.valid_title(p_title)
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
      version = version + 1, updated_at = now(), missed_areas = '[]',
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
  if existing.id is not null then perform private.follow_in_later_drafts(result, existing.document); end if;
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

-- Closes a draft, or reopens it, at the version the caller loaded. A draft is
-- closed once something from it is recorded, by completing an activity scheduled
-- from it or by recording it without scheduling, and nothing from it is still
-- planned. Closing leaves `version` alone: plans and records refer to it.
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
    or not (
      exists (select 1 from public.garden_activities where garden_id = p_garden_id and source_draft_id = p_draft_id and status = 'completed')
      or exists (select 1 from public.garden_records where garden_id = p_garden_id and source_draft_id = p_draft_id and deleted_at is null)
    )
  ) then
    raise exception 'Record work from the draft, and complete what is planned, before closing' using errcode = 'P4523';
  end if;
  -- Keep the content version used by existing plans and history.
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
-- seedbed and the settings of its stages. Checks that the draft is open and that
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
  return private.without_stages(draft.document - 'seedbed');
end;
$$;

-- The turns the drafts of a garden plant its areas in, by area id, for Actual state to draw
-- on the recorded garden: a record holds no turns (see `private.stage_settings`). For each
-- area, the draft that counts is the open one changed last that holds it, or else the closed
-- one changed last, and the area is answered only when that draft plants it in turns. So an
-- area whose turns were ended in an open draft has none, whatever an older closed draft says.
-- Drafts changed at the same moment, as those a recording changes together are, count in the
-- order they were made: the earlier one is the plan the garden reaches first.
-- It runs under the caller's rights: the read rule of garden_drafts answers someone who is
-- not a member of the garden with no draft, and so with no turns.
create function public.load_garden_turns(p_garden_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_object_agg(counted.area_id, counted.succession)
    filter (where jsonb_typeof(counted.succession) = 'object'), '{}'::jsonb)
  from (
    select distinct on (area->>'id') area->>'id' as area_id, area->'succession' as succession
    from public.garden_drafts d
    cross join lateral jsonb_array_elements(d.document->'beds') bed
    cross join lateral jsonb_array_elements(bed#>'{areaPlan,areas}') area
    where d.garden_id = p_garden_id
    order by area->>'id', d.closed_at is not null, d.updated_at desc, d.created_at, d.id
  ) counted
$$;

grant execute on function
  public.save_garden_draft(uuid, uuid, bigint, uuid, text, jsonb),
  public.delete_garden_draft(uuid, uuid, bigint),
  public.set_garden_draft_closed(uuid, uuid, bigint, boolean),
  public.list_garden_draft_creators(uuid),
  public.load_garden_turns(uuid)
to authenticated;
