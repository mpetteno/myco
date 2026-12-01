begin;

-- A durable import receipt makes retries safe, including after an imported draft
-- has intentionally been deleted. Existing layouts and checkpoints stay intact.
create table public.garden_draft_imports (
  garden_id uuid primary key references public.gardens(id) on delete cascade,
  draft_id uuid not null unique,
  source_version bigint not null check (source_version > 0),
  imported_at timestamptz not null default now()
);
alter table public.garden_draft_imports enable row level security;
revoke all on public.garden_draft_imports from public,anon,authenticated;

create function public.myco_import_working_drafts()
returns integer language plpgsql security definer set search_path='' as $$
declare garden public.gardens; draft_id uuid; request_id uuid; document jsonb; imported integer:=0;
begin
  for garden in select * from public.gardens order by id for update loop
    if exists(select 1 from public.garden_draft_imports i where i.garden_id=garden.id) then continue; end if;
    draft_id:=md5('myco:working-draft-import:'||garden.id::text)::uuid;
    if exists(select 1 from public.garden_drafts d where d.id=draft_id) then
      raise exception 'Imported draft identifier already exists; review before importing';
    end if;
    request_id:=gen_random_uuid();
    document:=jsonb_build_object('name',garden.name,'dimensions',jsonb_build_object('widthCm',garden.width_cm,'lengthCm',garden.length_cm),'beds',garden.beds);
    insert into public.garden_drafts(id,garden_id,title,document,created_by,last_request_id,last_request_actor,last_request_payload)
      values(draft_id,garden.id,garden.name,document,garden.owner_id,request_id,garden.owner_id,jsonb_build_array(garden.name,document));
    insert into public.garden_draft_imports(garden_id,draft_id,source_version) values(garden.id,draft_id,garden.version);
    imported:=imported+1;
  end loop;
  return imported;
end; $$;
revoke all on function public.myco_import_working_drafts() from public,anon,authenticated;
select public.myco_import_working_drafts();
notify pgrst,'reload schema';
commit;
