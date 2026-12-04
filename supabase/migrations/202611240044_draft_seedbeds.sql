begin;

create function public.myco_valid_draft_seedbed(seedbed jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  item jsonb;
  plant jsonb;
  field text;
  quantity numeric;
begin
  if jsonb_typeof(seedbed) is distinct from 'object'
    or jsonb_typeof(seedbed->'links') is distinct from 'array'
    or jsonb_typeof(seedbed->'manual') is distinct from 'array' then
    return false;
  end if;

  for item in select value from jsonb_array_elements(seedbed->'links') loop
    foreach field in array array['bedId', 'areaId', 'cropKey'] loop
      if jsonb_typeof(item->field) is distinct from 'string' or btrim(item->>field) = ''
        or length(item->>field) > 257 then return false; end if;
    end loop;
  end loop;

  for item in select value from jsonb_array_elements(seedbed->'manual') loop
    plant := item->'plant';
    foreach field in array array['id', 'name'] loop
      if jsonb_typeof(plant->field) is distinct from 'string' or btrim(plant->>field) = ''
        or length(plant->>field) > 257 then return false; end if;
    end loop;
    if jsonb_typeof(plant->'typeVersion') is distinct from 'number'
      or jsonb_typeof(item->'seeds') is distinct from 'number' then return false; end if;
    quantity := (plant->>'typeVersion')::numeric;
    if quantity <> trunc(quantity) or quantity not between 1 and 9007199254740991 then return false; end if;
    quantity := (item->>'seeds')::numeric;
    if quantity <> trunc(quantity) or quantity not between 1 and 2147483647 then return false; end if;
    if plant ?| array['cultivarId', 'cultivarName', 'cultivarVersion'] then
      foreach field in array array['cultivarId', 'cultivarName'] loop
        if jsonb_typeof(plant->field) is distinct from 'string' or btrim(plant->>field) = ''
          or length(plant->>field) > 257 then return false; end if;
      end loop;
      if jsonb_typeof(plant->'cultivarVersion') is distinct from 'number' then return false; end if;
      quantity := (plant->>'cultivarVersion')::numeric;
      if quantity <> trunc(quantity) or quantity not between 1 and 9007199254740991 then return false; end if;
    end if;
  end loop;

  return not exists (
    select 1 from jsonb_array_elements(seedbed->'links') link
    group by link->>'bedId', link->>'areaId', link->>'cropKey' having count(*) > 1
  ) and not exists (
    select 1 from jsonb_array_elements(seedbed->'manual') entry
    group by entry #>> '{plant,id}', entry #>> '{plant,cultivarId}' having count(*) > 1
  );
end;
$$;
revoke all on function public.myco_valid_draft_seedbed(jsonb) from public, anon, authenticated;

alter table public.garden_drafts
  add constraint garden_drafts_valid_seedbed
  check (not (document ? 'seedbed') or public.myco_valid_draft_seedbed(document->'seedbed'));

create or replace function public.save_garden_draft(p_garden_id uuid,p_draft_id uuid,p_expected_version bigint,p_request_id uuid,p_title text,p_document jsonb)
returns public.garden_drafts language plpgsql security definer set search_path='' as $$
declare garden public.gardens; existing public.garden_drafts; result public.garden_drafts; payload jsonb;
begin
  garden := public.myco_activity_garden(p_garden_id);
  if p_draft_id is null or p_request_id is null or p_title is null or length(btrim(p_title)) not between 1 and 120
    or not public.myco_valid_history_document(p_document)
    or (p_document ? 'seedbed' and not public.myco_valid_draft_seedbed(p_document->'seedbed')) then raise exception 'Check draft title and garden layout' using errcode='22023'; end if;
  payload := jsonb_build_array(btrim(p_title),p_document);
  select * into existing from public.garden_drafts where id=p_draft_id for update;
  if found then
    if existing.garden_id<>garden.id then raise exception 'Draft unavailable' using errcode='42501'; end if;
    if existing.last_request_id=p_request_id and existing.last_request_actor=(select auth.uid()) then
      if existing.last_request_payload=payload then return existing; end if;
      raise exception 'Request already used' using errcode='22023';
    end if;
    if p_expected_version is null or existing.version<>p_expected_version then raise exception 'Draft changed; reload before saving' using errcode='40001'; end if;
    -- Clients that predate draft seedbeds continue to save the garden document.
    update public.garden_drafts set title=btrim(p_title),
      document=case when existing.document ? 'seedbed' and not (p_document ? 'seedbed')
        then p_document || jsonb_build_object('seedbed',existing.document->'seedbed') else p_document end,
      version=version+1,updated_at=clock_timestamp(),
      last_request_id=p_request_id,last_request_actor=(select auth.uid()),last_request_payload=payload where id=existing.id returning * into result;
  else
    if p_expected_version is not null then raise exception 'Draft unavailable' using errcode='P0002'; end if;
    insert into public.garden_drafts(id,garden_id,title,document,created_by,last_request_id,last_request_actor,last_request_payload)
      values(p_draft_id,garden.id,btrim(p_title),p_document,(select auth.uid()),p_request_id,(select auth.uid()),payload) returning * into result;
  end if;
  return result;
end; $$;

-- Read a saved source under the same garden lock used for planning and recording.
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
  return draft.document - 'seedbed';
end; $$;

notify pgrst, 'reload schema';

commit;
