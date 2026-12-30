-- Bed names: a new name for a bed, everywhere it is written.
--
-- A bed is known by its id, and its name is a label: giving it another one is
-- no work, so it makes no activity and no record. The name is written in each
-- record's scene, in the drafts, in the work planned from them and in the
-- seedbed's lines, and a change compares its bed with the garden as recorded.
-- So the rename writes the new name in all of them, or planned work on the bed
-- would no longer apply and the drafts would propose the old name as work.
-- The functions that write a name in a scene, in layout changes and in the
-- seedbed's lines are in the layout_changes migration, as the checks of drafts,
-- records and activities use them too.

-- ---------------------------------------------------------------------------
-- Renaming a bed
-- ---------------------------------------------------------------------------

-- Gives a bed of the garden as recorded today a new name, on every day that
-- shows the old one, in the drafts that still use it, open or closed, and in
-- the work and the seedbed's history that name it. A draft that calls the bed
-- something else keeps its own name for it. Nothing else changes: the records
-- keep no recovery copy, as the old name can be given again. The caller names
-- the latest record it saw, and is answered with it.
create function public.rename_garden_bed(
  p_garden_id uuid, p_bed_id text, p_seen_record_id uuid, p_seen_record_version bigint, p_request_id uuid, p_name text
) returns public.garden_records
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; latest public.garden_records; draft public.garden_drafts;
  was text; new_name text := btrim(p_name); request_hash text;
begin
  garden := private.lock_garden(p_garden_id);
  if p_bed_id is null or p_seen_record_id is null or p_seen_record_version is null or p_request_id is null
    or p_name is null or not private.valid_name(p_name) then
    raise exception 'Check the name of the bed' using errcode = '22023';
  end if;
  request_hash := private.request_hash(jsonb_build_array('rename-bed', p_bed_id, new_name));
  latest := private.latest_record(garden.id);
  if private.replayed(p_request_id, request_hash, latest.last_request_id, latest.last_request_actor,
    latest.last_request_hash) then return latest; end if;
  latest := private.seen_record(garden, p_seen_record_id, p_seen_record_version, null);
  was := private.scene_bed(latest.scene, p_bed_id)->>'name';
  if was is null then raise exception 'Choose a bed in the recorded garden' using errcode = '22023'; end if;
  if was = new_name then return latest; end if;

  update public.garden_records set scene = private.relabel_scene(scene, p_bed_id, was, new_name),
    version = version + 1, updated_at = now()
  where garden_id = garden.id and deleted_at is null and private.scene_bed(scene, p_bed_id)->>'name' = was;

  -- An editor that still holds the old name is refused at the draft's new
  -- version. What was planned or recorded from the version before was made from
  -- the same draft, so it follows.
  for draft in select * from public.garden_drafts
    where garden_id = garden.id and private.scene_bed(document, p_bed_id)->>'name' = was loop
    update public.garden_drafts set document = private.relabel_scene(document, p_bed_id, was, new_name),
      version = version + 1, updated_at = now()
    where id = draft.id;
    update public.garden_activities set source_draft_version = draft.version + 1
    where source_draft_id = draft.id and source_draft_version = draft.version;
    update public.garden_records set source_draft_version = draft.version + 1
    where source_draft_id = draft.id and source_draft_version = draft.version;
  end loop;
  update public.garden_draft_activities set version = version + 1, activities = (
    select jsonb_agg(case when item ? 'sowingLines' then item || jsonb_build_object('sowingLines',
      private.relabel_lines(item->'sowingLines', p_bed_id, was, new_name)) else item end order by n)
    from jsonb_array_elements(activities) with ordinality a(item, n))
  where garden_id = garden.id and exists (select 1 from jsonb_array_elements(activities) item
    where private.relabel_lines(item->'sowingLines', p_bed_id, was, new_name) is distinct from item->'sowingLines');

  update public.garden_activities set
    bed_name = case when bed_id = p_bed_id and bed_name = was then new_name else bed_name end,
    planned_snapshot = private.relabel_scene(planned_snapshot, p_bed_id, was, new_name),
    activity_changes = private.relabel_changes(activity_changes, p_bed_id, was, new_name),
    seedbed_lines = private.relabel_lines(seedbed_lines, p_bed_id, was, new_name)
  where garden_id = garden.id and ((bed_id = p_bed_id and bed_name = was)
    or private.scene_bed(planned_snapshot, p_bed_id)->>'name' = was
    or private.relabel_changes(activity_changes, p_bed_id, was, new_name) is distinct from activity_changes
    or private.relabel_lines(seedbed_lines, p_bed_id, was, new_name) is distinct from seedbed_lines);
  update public.garden_seedbed_events set changes = (
    select jsonb_agg(case when change ? 'area' then change || jsonb_build_object('area',
      private.relabel_source(change->'area', p_bed_id, was, new_name)) else change end order by n)
    from jsonb_array_elements(changes) with ordinality c(change, n))
  where garden_id = garden.id and changes @> jsonb_build_array(jsonb_build_object('area',
    jsonb_build_object('bedId', p_bed_id, 'bedName', was)));

  update public.garden_records set last_request_id = p_request_id, last_request_actor = (select auth.uid()),
    last_request_hash = request_hash
  where id = latest.id returning * into latest;
  return latest;
end;
$$;

grant execute on function public.rename_garden_bed(uuid, text, uuid, bigint, uuid, text) to authenticated;
