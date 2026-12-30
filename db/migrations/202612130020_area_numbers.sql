-- Area numbers: the number an area has in the drawing, everywhere it is kept.
--
-- An area is known by its id, and its number is a label: its place among the
-- areas of its bed, which every scene keeps in the order of the drawing (see
-- private.areas_in_place). Moving, adding or removing an area gives the others
-- another number, so work that names one is renumbered: planned work follows
-- the draft it comes from, and completed work the garden as recorded last. An
-- area that is no longer there keeps the number it had. Nothing else of the
-- work changes, so it keeps its version.
--
-- The numbers are data: `area_number` for the work of one area, and `area_numbers`
-- for every work that names areas, which the record that completes it repeats.
-- No text is ever read for a number or written again: the title, the recap and
-- the lines of a work hold the mark `{#}` where the app shows these numbers
-- (src/domain/activities/areaMark.ts), and are left as they were saved.

-- ---------------------------------------------------------------------------
-- Writing a number
-- ---------------------------------------------------------------------------

create function private.area_number(scene jsonb, p_bed_id text, p_area_id text) returns integer
language sql immutable set search_path = '' as $$
  select n::integer from jsonb_array_elements(private.bed_areas(private.scene_bed(scene, p_bed_id)))
    with ordinality a(area, n) where area->>'id' = p_area_id
$$;

-- The numbers of the areas an activity names: "3" for the work of one area, "2–4, 6" for a
-- mulch several areas share or for plants taken out of several. An area the scene does not
-- have goes by its number in `earlier`, when one is given. Null when the work names none,
-- or when one of them is in neither.
create function private.area_numbers(activity public.garden_activities, scene jsonb, earlier jsonb default null) returns text
language sql immutable set search_path = '' as $$
  with named as (
    select coalesce(private.area_number(scene, activity.bed_id, area), private.area_number(earlier, activity.bed_id, area)) as n
    from (
      select activity.area_id as area where activity.area_id is not null
      union all
      select change->>'area' from jsonb_array_elements(activity.activity_changes) change
      where activity.area_id is null and ((activity.activity_type = 'mulch' and change->>'facet' = 'mulch')
        or (activity.activity_type = 'planting' and change->>'facet' in ('crop', 'plant-removal')))
    ) areas
  ), runs as (
    select min(n) as first, max(n) as last
    from (select n, n - row_number() over (order by n) as run from named) numbered group by run
  )
  select case when not exists (select 1 from named where n is null) then (
    select string_agg(case when first = last then first::text else first || '–' || last end, ', ' order by first, last) from runs)
    end
$$;

-- The area seedlings go to: { bedId, bedName, areaId, areaNumber, count }.
create function private.numbered_source(source jsonb, scene jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select source || coalesce((select jsonb_build_object('areaNumber', number)
    from (select private.area_number(scene, source->>'bedId', source->>'areaId') as number) found
    where number is not null), '{}')
$$;

create function private.numbered_lines(lines jsonb, scene jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(case when jsonb_typeof(line->'sources') = 'array' then line || jsonb_build_object('sources',
      coalesce((select jsonb_agg(private.numbered_source(source, scene) order by m)
        from jsonb_array_elements(line->'sources') with ordinality s(source, m)), '[]')) else line end order by n), lines)
  from jsonb_array_elements(lines) with ordinality l(line, n)
$$;

create function private.numbered_amendments(lines jsonb, scene jsonb, p_bed_id text) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(line || jsonb_build_object('areas', coalesce((
      select jsonb_agg(area || jsonb_build_object('number',
        coalesce(private.area_number(scene, p_bed_id, area->>'id'), (area->>'number')::integer)) order by m)
      from jsonb_array_elements(line->'areas') with ordinality a(area, m)), '[]')) order by n), lines)
  from jsonb_array_elements(lines) with ordinality l(line, n)
$$;

-- An activity with its areas numbered as in the scene.
create function private.numbered_activity(activity public.garden_activities, scene jsonb)
returns public.garden_activities
language plpgsql immutable set search_path = '' as $$
declare numbers text := private.area_numbers(activity, scene);
begin
  if scene is null then return activity; end if;
  if numbers is not null then
    if activity.area_id is not null then activity.area_number := numbers::integer; end if;
    activity.area_numbers := numbers;
  end if;
  if jsonb_typeof(activity.seedbed_lines) = 'array' then
    activity.seedbed_lines := private.numbered_lines(activity.seedbed_lines, scene);
  end if;
  activity.amendments := private.numbered_amendments(activity.amendments, scene, activity.bed_id);
  activity.completed_amendments := private.numbered_amendments(activity.completed_amendments, scene, activity.bed_id);
  return activity;
end;
$$;

-- The seedlings of an event name the area they went to.
create function private.numbered_event(changes jsonb, scene jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(case when jsonb_typeof(change->'area') = 'object'
      then change || jsonb_build_object('area', private.numbered_source(change->'area', scene)) else change end order by n), changes)
  from jsonb_array_elements(changes) with ordinality c(change, n)
$$;

-- ---------------------------------------------------------------------------
-- When a number is written
-- ---------------------------------------------------------------------------

-- Where the areas of an activity are numbered: null for cancelled work and for
-- planned work without a draft, which keep the numbers they have.
create function private.numbering_scene(activity public.garden_activities) returns jsonb
language sql stable set search_path = '' as $$
  select case activity.status
    when 'completed' then (private.latest_record(activity.garden_id)).scene
    when 'planned' then (select document from public.garden_drafts where id = activity.source_draft_id) end
$$;

-- An activity is written with the numbers of today, and the record that completes it repeats them.
-- New work that names an area its scene does not have says the number the area has in the garden
-- as recorded last, and the work of one area the number it came with.
create function private.number_activity() returns trigger
language plpgsql set search_path = '' as $$
declare scene jsonb := private.numbering_scene(new);
begin
  new := private.numbered_activity(new, scene);
  if tg_op = 'INSERT' and new.area_numbers is null then
    new.area_numbers := coalesce(private.area_numbers(new, scene, (private.latest_record(new.garden_id)).scene),
      new.area_number::text);
  end if;
  if new.completion_record_id is not null then
    update public.garden_records set area_numbers = new.area_numbers
    where id = new.completion_record_id and area_numbers is distinct from new.area_numbers;
  end if;
  return new;
end;
$$;
create trigger garden_activities_number before insert or update on public.garden_activities
for each row execute function private.number_activity();

create function private.number_seedbed_event() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.changes := private.numbered_event(new.changes, (private.latest_record(new.garden_id)).scene);
  return new;
end;
$$;
create trigger garden_seedbed_events_number before insert on public.garden_seedbed_events
for each row execute function private.number_seedbed_event();

-- The work that names an area another way than the scene does; writing it numbers it.
create function private.renumber_activities(p_garden_id uuid, p_draft_id uuid, p_scene jsonb) returns void
language sql set search_path = '' as $$
  update public.garden_activities a set title = title
  where a.garden_id = p_garden_id
    and case when p_draft_id is null then a.status = 'completed'
      else a.status = 'planned' and a.source_draft_id = p_draft_id end
    and private.numbered_activity(a, p_scene) is distinct from a
$$;

create function private.number_draft_work() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform private.renumber_activities(new.garden_id, new.id, new.document);
  return new;
end;
$$;
create trigger garden_drafts_number_work after update of document on public.garden_drafts
for each row execute function private.number_draft_work();

-- Only what is recorded last numbers the work, so a change to an earlier day
-- leaves it alone, unless the record was the last until it was moved or deleted.
create function private.number_recorded_work() returns trigger
language plpgsql set search_path = '' as $$
declare latest public.garden_records := private.latest_record(new.garden_id);
begin
  if latest.id is null or (latest.id <> new.id and new.deleted_at is null
    and coalesce(old.record_date, new.record_date) = new.record_date) then return new; end if;
  perform private.renumber_activities(new.garden_id, null, latest.scene);
  update public.garden_seedbed_events e set changes = private.numbered_event(e.changes, latest.scene)
  where e.garden_id = new.garden_id and private.numbered_event(e.changes, latest.scene) <> e.changes;
  return new;
end;
$$;
create trigger garden_records_number_work after insert or update of scene, record_date, deleted_at
on public.garden_records for each row execute function private.number_recorded_work();
