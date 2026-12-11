begin;

-- Keep draft layout changes scoped to the garden and beds.
alter function public.myco_draft_activity_changes(jsonb,jsonb,text,text,text)
  rename to myco_draft_activity_changes_before_actual_composters;
create function public.myco_draft_activity_changes(base jsonb,target jsonb,activity text,scope_bed text,scope_area text)
returns jsonb language sql immutable set search_path='' as $$
  select public.myco_draft_activity_changes_before_actual_composters(
    base-'composters',target-'composters',activity,scope_bed,scope_area)
$$;
revoke all on function public.myco_draft_activity_changes(jsonb,jsonb,text,text,text) from public,anon,authenticated;

create function public.save_actual_garden_composters(p_garden_id uuid,p_layout_id uuid,p_layout_version bigint,
  p_event_id uuid,p_date date,p_title text,p_composters jsonb)
returns public.garden_layout_events language plpgsql security definer set search_path='' as $$
declare garden public.gardens; latest public.garden_layout_events; existing public.garden_layout_events; scene jsonb;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_event_id is null or p_date is null or jsonb_typeof(p_composters) is distinct from 'array' then
    raise exception 'Check the composter change' using errcode='22023';
  end if;
  select * into existing from public.garden_layout_events where id=p_event_id and garden_id=garden.id;
  if found then
    if existing.last_request_id=p_event_id and existing.actor_id=(select auth.uid())
      and existing.event_date=p_date and existing.snapshot->'composters'=p_composters then return existing; end if;
    raise exception 'This request was already used' using errcode='40001';
  end if;
  select * into latest from public.garden_layout_events where garden_id=garden.id and deleted_at is null
    and event_date<=p_date order by event_date desc,event_order desc limit 1;
  if latest.id is distinct from p_layout_id or latest.version is distinct from p_layout_version then
    raise exception 'The current layout changed' using errcode='40001';
  end if;
  scene := coalesce(latest.display_snapshot,public.myco_activity_empty_scene(garden))
    || jsonb_build_object('composters',p_composters);
  return public.save_garden_history_event(garden.id,p_event_id,null,p_event_id,p_date,p_title,'',scene,'layout',null);
end; $$;
revoke all on function public.save_actual_garden_composters(uuid,uuid,bigint,uuid,date,text,jsonb) from public,anon;
grant execute on function public.save_actual_garden_composters(uuid,uuid,bigint,uuid,date,text,jsonb) to authenticated;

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
  return public.myco_strip_ground_work(draft.document - array['seedbed','composters']);
end; $$;

create or replace function public.record_garden_draft(p_garden_id uuid,p_draft_id uuid,p_draft_version bigint,p_event_id uuid,p_request_id uuid,p_date date,p_title text,p_notes text,p_bed_id text)
returns public.garden_layout_events language plpgsql security definer set search_path='' as $$
declare garden public.gardens; existing public.garden_layout_events; result public.garden_layout_events; document jsonb; actual_bins jsonb;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_event_id is null or p_request_id is null or p_draft_version is null or p_draft_version<1
    or p_date is null or p_date not between date '0001-01-01' and date '9999-12-31'
    or p_title is null or length(btrim(p_title)) not between 1 and 120 or length(coalesce(p_notes,''))>2000
    or (p_bed_id is not null and length(btrim(p_bed_id)) not between 1 and 128) then raise exception 'Check the recorded draft details' using errcode='22023'; end if;
  select * into existing from public.garden_layout_events where id=p_event_id for update;
  if found then
    if existing.garden_id<>garden.id then raise exception 'Record unavailable' using errcode='42501'; end if;
    if existing.deleted_at is null and existing.actor_id=(select auth.uid()) and existing.last_request_id=p_request_id
      and existing.event_date=p_date and existing.title=btrim(p_title) and existing.notes=btrim(coalesce(p_notes,''))
      and existing.bed_id is not distinct from p_bed_id and existing.source_draft_id is not distinct from p_draft_id and existing.source_draft_version=p_draft_version then return existing; end if;
    raise exception 'Record changed or request already used' using errcode='40001';
  end if;
  document := public.myco_draft_document(garden,p_draft_id,p_draft_version);
  select display_snapshot->'composters' into actual_bins from public.garden_layout_events
    where garden_id=garden.id and deleted_at is null and event_date<=p_date order by event_date desc,event_order desc limit 1;
  document := (document-'composters') || case when actual_bins is null then '{}'::jsonb
    else jsonb_build_object('composters',actual_bins) end;
  if not public.myco_valid_history_document(document) then
    raise exception 'The draft conflicts with the recorded composters' using errcode='P4511';
  end if;
  if p_bed_id is not null and not exists(select 1 from jsonb_array_elements(document->'beds') b where b->>'id'=p_bed_id) then raise exception 'Choose a bed in this draft' using errcode='22023'; end if;
  insert into public.garden_layout_events(id,garden_id,event_date,title,notes,source_version,snapshot,actor_id,event_kind,bed_id,last_request_id,source_draft_id,source_draft_version)
    values(p_event_id,garden.id,p_date,btrim(p_title),btrim(coalesce(p_notes,'')),garden.version,document,(select auth.uid()),case when p_bed_id is null then 'layout' else 'bed' end,p_bed_id,p_request_id,p_draft_id,p_draft_version) returning * into result;
  return result;
end; $$;

notify pgrst, 'reload schema';
commit;
