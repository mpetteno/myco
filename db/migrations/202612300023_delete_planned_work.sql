-- Deleting planned work: one planned or cancelled activity for good, and with a
-- draft the work it put in the calendar.
--
-- Cancelling keeps an entry in the calendar, and a draft deleted without its
-- work leaves that work planned with no draft to unplan it from. Work done is
-- never deleted here: undo_garden_activity takes it back.

-- Deletes a planned or cancelled activity, whether its draft is still there or
-- not. A green manure sowing stays while its cut is planned.
create function public.delete_garden_activity(p_garden_id uuid, p_activity_id uuid, p_expected_version bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; activity public.garden_activities;
begin
  garden := private.lock_garden(p_garden_id);
  if p_activity_id is null or p_expected_version is null or p_expected_version < 1 then
    raise exception 'Choose a planned activity' using errcode = '22023';
  end if;
  select * into activity from public.garden_activities where id = p_activity_id and garden_id = garden.id for update;
  -- Already gone: a retry after a lost response succeeds.
  if not found then return; end if;
  if activity.version <> p_expected_version or activity.status = 'completed' then
    raise exception 'Activity changed; review again' using errcode = '40001';
  end if;
  if exists (select 1 from public.garden_activities cut
    where cut.status = 'planned' and cut.green_manure_sowing_id = activity.id) then
    raise exception 'Delete the linked cut first' using errcode = 'P4516';
  end if;
  delete from public.garden_activities where id = activity.id;
end;
$$;

-- Deletes a draft at the version the caller loaded. With `p_with_planned` the
-- activities still planned from it go too; without, they stay in the calendar.
-- Completed and cancelled work stays either way. The app before this migration
-- sends the first three arguments only.
drop function public.delete_garden_draft(uuid, uuid, bigint);
create function public.delete_garden_draft(
  p_garden_id uuid, p_draft_id uuid, p_expected_version bigint, p_with_planned boolean default false
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; draft public.garden_drafts;
begin
  garden := private.lock_garden(p_garden_id);
  if p_draft_id is null or p_expected_version is null or p_expected_version < 1 or p_with_planned is null then
    raise exception 'Choose a saved draft' using errcode = '22023';
  end if;
  select * into draft from public.garden_drafts where id = p_draft_id for update;
  -- Already gone: a retry after a lost response succeeds.
  if not found then return; end if;
  if draft.garden_id <> garden.id then raise exception 'Draft unavailable' using errcode = '42501'; end if;
  if draft.version <> p_expected_version then raise exception 'Draft changed; review again' using errcode = '40001'; end if;
  if p_with_planned then
    -- A cut planned from another draft would be left without its sowing.
    if exists (
      select 1 from public.garden_activities sowing
      join public.garden_activities cut on cut.green_manure_sowing_id = sowing.id and cut.status = 'planned'
      where sowing.source_draft_id = draft.id and sowing.status = 'planned'
        and cut.source_draft_id is distinct from draft.id
    ) then
      raise exception 'Delete the linked cut first' using errcode = 'P4516';
    end if;
    delete from public.garden_activities where source_draft_id = draft.id and status = 'planned';
  end if;
  delete from public.garden_drafts where id = draft.id;
end;
$$;

grant execute on function
  public.delete_garden_activity(uuid, uuid, bigint),
  public.delete_garden_draft(uuid, uuid, bigint, boolean)
to authenticated;
