begin;

create function public.list_garden_draft_creators(p_garden_id uuid)
returns table(user_id uuid, display_label text)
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

revoke all on function public.list_garden_draft_creators(uuid) from public, anon, authenticated;
grant execute on function public.list_garden_draft_creators(uuid) to authenticated;

commit;
