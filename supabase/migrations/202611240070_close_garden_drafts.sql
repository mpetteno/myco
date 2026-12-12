begin;

alter table public.garden_drafts add column closed_at timestamptz;

create function public.set_garden_draft_closed(
  p_garden_id uuid, p_draft_id uuid, p_expected_updated_at timestamptz, p_closed boolean
) returns public.garden_drafts
language plpgsql security definer set search_path = '' as $$
declare draft public.garden_drafts;
begin
  -- The garden lock also serializes scheduling, completion, cancellation and draft edits.
  perform public.myco_activity_garden(p_garden_id);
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
    exists (select 1 from public.garden_tasks where garden_id = p_garden_id and source_draft_id = p_draft_id and status = 'planned')
    or not exists (select 1 from public.garden_tasks where garden_id = p_garden_id and source_draft_id = p_draft_id and status = 'completed')
  ) then
    raise exception 'Complete the draft activities before closing' using errcode = 'P4523';
  end if;
  -- Keep the content revision used by existing plans and history.
  update public.garden_drafts
    set closed_at = case when p_closed then statement_timestamp() end, updated_at = clock_timestamp()
    where id = draft.id returning * into draft;
  return draft;
end; $$;

revoke all on function public.set_garden_draft_closed(uuid, uuid, timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.set_garden_draft_closed(uuid, uuid, timestamptz, boolean) to authenticated;

create function public.myco_guard_closed_draft_edit()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.closed_at is not null then
    raise exception 'Reopen this draft before editing' using errcode = 'P4524';
  end if;
  return new;
end; $$;

revoke all on function public.myco_guard_closed_draft_edit() from public, anon, authenticated;
create trigger garden_drafts_guard_closed_edit before update of title, document on public.garden_drafts
  for each row execute function public.myco_guard_closed_draft_edit();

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
  if draft.closed_at is not null then raise exception 'Reopen this draft before using it' using errcode='P4524'; end if;
  if draft.version<>p_version then raise exception 'Draft changed; review again' using errcode='40001'; end if;
  return public.myco_strip_ground_work(draft.document - array['seedbed','composters']);
end; $$;

notify pgrst, 'reload schema';
commit;
