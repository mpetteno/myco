begin;

drop function public.record_garden_draft(uuid,uuid,bigint,uuid,uuid,date,text,text,text);

create function public.record_garden_draft(p_garden_id uuid,p_draft_id uuid,p_draft_version bigint,p_event_id uuid,p_request_id uuid,p_date date,p_title text,p_notes text,p_bed_id text,p_time_zone text default 'UTC')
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
  if p_date > (now() at time zone coalesce(p_time_zone,'UTC'))::date then
    raise exception 'Choose today or an earlier date to record this draft' using errcode='P4522';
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

revoke all on function public.record_garden_draft(uuid,uuid,bigint,uuid,uuid,date,text,text,text,text) from public,anon,authenticated;
grant execute on function public.record_garden_draft(uuid,uuid,bigint,uuid,uuid,date,text,text,text,text) to authenticated;

notify pgrst, 'reload schema';
commit;
