-- Care put aside: what a garden's people decide about the care its crops ask for.
--
-- Care that is due is worked out in the app, from the planted garden, the care
-- rules of the catalogue and the care activities done. These functions keep the
-- two choices that take a care off that list: skipping one occurrence, and not
-- following a care for a crop at all. Either is taken back by removing its mark.
--
-- Its table is in the garden_tables migration.

-- Puts care aside. `p_marks` is a list of up to 500
-- { id, kind, ruleId, cropId, bedId?, areaIds?, day? }: `kind` is `not_followed`
-- for a care the garden does not follow for a crop, or `skipped` for one
-- occurrence, which names its bed, the areas of it and the day it counts as dealt
-- with. The rule is one first written that the catalogue holds. A mark the garden
-- already has, by its id or as the same care not followed for the same crop, is
-- left as it is, so a request sent again writes nothing twice.
create function public.mark_garden_care(p_garden_id uuid, p_marks jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uuid_text constant text := '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$';
begin
  perform private.lock_garden(p_garden_id);
  if jsonb_typeof(p_marks) is distinct from 'array' or jsonb_array_length(p_marks) not between 1 and 500
    or exists (select 1 from jsonb_array_elements(p_marks) mark
      where jsonb_typeof(mark) <> 'object'
        or mark - array['id', 'kind', 'ruleId', 'cropId', 'bedId', 'areaIds', 'day'] <> '{}'::jsonb
        or coalesce(mark->>'id', '') !~ uuid_text or coalesce(mark->>'ruleId', '') !~ uuid_text
        or coalesce(mark->>'kind', '') not in ('skipped', 'not_followed')
        or jsonb_typeof(mark->'cropId') is distinct from 'string'
        or (mark ? 'bedId' and jsonb_typeof(mark->'bedId') <> 'string')
        or (mark ? 'day' and coalesce(mark->>'day', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')) then
    raise exception 'Check the care to put aside' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_array_elements(p_marks) mark
    where not exists (select 1 from public.care_rules r
      where r.id = (mark->>'ruleId')::uuid and r.replaces_id is null)) then
    raise exception 'Choose a care of the catalogue' using errcode = '22023';
  end if;
  if exists (select 1 from public.garden_care_marks m
    where m.garden_id <> p_garden_id
      and m.id in (select (mark->>'id')::uuid from jsonb_array_elements(p_marks) mark)) then
    raise exception 'Care mark unavailable' using errcode = '42501';
  end if;
  begin
    insert into public.garden_care_marks(id, garden_id, kind, rule_id, crop_id, bed_id, area_ids, day, actor_id)
    select (mark->>'id')::uuid, p_garden_id, mark->>'kind', (mark->>'ruleId')::uuid, mark->>'cropId',
      mark->>'bedId', mark->'areaIds', (mark->>'day')::date, (select auth.uid())
    from jsonb_array_elements(p_marks) with ordinality as marks(mark, n) order by n
    on conflict do nothing;
  exception when check_violation or datetime_field_overflow or invalid_datetime_format then
    raise exception 'Check the care to put aside' using errcode = '22023';
  end;
end;
$$;

-- Takes marks back: the care is due again, or followed again. A mark that is
-- already gone is no error.
create function public.unmark_garden_care(p_garden_id uuid, p_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_garden(p_garden_id);
  delete from public.garden_care_marks where garden_id = p_garden_id and id = any (p_ids);
end;
$$;

grant execute on function public.mark_garden_care(uuid, jsonb), public.unmark_garden_care(uuid, uuid[])
to authenticated;
