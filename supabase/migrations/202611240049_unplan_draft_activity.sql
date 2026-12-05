begin;

create function public.unplan_garden_draft_activity(p_garden_id uuid, p_draft_id uuid,
  p_draft_version bigint, p_task_id uuid, p_task_version bigint)
returns void language plpgsql security definer set search_path='' as $$
declare garden public.gardens; task public.garden_tasks;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_draft_id is null or p_task_id is null or p_task_version is null or p_task_version<1 then
    raise exception 'Choose a planned draft activity' using errcode='22023';
  end if;
  perform public.myco_draft_document(garden,p_draft_id,p_draft_version);
  if exists (select 1 from public.garden_layout_events
    where garden_id=garden.id and source_draft_id=p_draft_id and source_draft_version=p_draft_version
      and event_kind='layout' and planned_date is null and deleted_at is null) then
    raise exception 'This draft version has been recorded' using errcode='P4514';
  end if;
  select * into task from public.garden_tasks where id=p_task_id and garden_id=garden.id for update;
  -- Allow retry if the first request succeeded but its response was lost.
  if not found then return; end if;
  if task.source_draft_id is distinct from p_draft_id then
    raise exception 'Activity unavailable in this draft' using errcode='42501';
  end if;
  if task.version<>p_task_version or task.status<>'planned' then
    raise exception 'Activity changed; review again' using errcode='40001';
  end if;
  delete from public.garden_tasks where id=task.id;
end; $$;

revoke all on function public.unplan_garden_draft_activity(uuid,uuid,bigint,uuid,bigint) from public,anon,authenticated;
grant execute on function public.unplan_garden_draft_activity(uuid,uuid,bigint,uuid,bigint) to authenticated;

notify pgrst, 'reload schema';
commit;
