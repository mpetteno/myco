-- Calendar sync: a private feed of a garden's work for calendar apps.
--
-- The owner of a garden can create one subscription. Its id is the secret part
-- of the feed address; resetting it replaces the id and so revokes the old
-- address. The calendar-feed Edge Function reads the feed with the service role.
begin;

create table public.garden_calendar_subscriptions (
  garden_id uuid primary key references public.gardens(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null unique default gen_random_uuid(),
  statuses text[] not null,
  activity_types text[] not null
);
alter table public.garden_calendar_subscriptions enable row level security;

-- Loads, saves, resets or disables the subscription of a garden the caller owns.
create function public.manage_garden_calendar_subscription(p_garden_id uuid, p_action text, p_expected_id uuid default null, p_statuses text[] default null, p_activity_types text[] default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid := auth.uid();
  subscription public.garden_calendar_subscriptions;
begin
  if p_action is null or p_action not in ('load', 'save', 'reset', 'disable') then
    raise exception 'Invalid calendar subscription action' using errcode = '22023';
  end if;

  if p_action = 'load' then
    perform 1 from public.gardens g where g.id = p_garden_id and g.owner_id = owner;
  else
    perform 1 from public.gardens g where g.id = p_garden_id and g.owner_id = owner for update;
  end if;
  if not found then
    raise exception 'Garden ownership required' using errcode = '42501';
  end if;

  select s.* into subscription from public.garden_calendar_subscriptions s where s.garden_id = p_garden_id;
  if p_action <> 'load' and subscription.id is distinct from p_expected_id then
    raise exception 'Calendar subscription changed' using errcode = '40001';
  end if;

  if p_action = 'save' then
    if coalesce(cardinality(p_statuses), 0) not between 1 and 2
      or not (p_statuses <@ array['planned', 'completed'])
      or coalesce(cardinality(p_activity_types), 0) not between 1 and 12
      or not (p_activity_types <@ array['layout','planting','mulch','care','harvest','other',
        'seedbed_sowing','transplant','seedbed_loss','seedbed_discard','prepare_ground','apply_product']) then
      raise exception 'Choose valid calendar statuses and activity types' using errcode = '22023';
    end if;
    insert into public.garden_calendar_subscriptions (garden_id, owner_id, statuses, activity_types)
      values (p_garden_id, owner, p_statuses, p_activity_types)
      on conflict (garden_id) do update
        set statuses = excluded.statuses, activity_types = excluded.activity_types
      returning * into subscription;
  elsif p_action = 'disable' then
    delete from public.garden_calendar_subscriptions where garden_id = p_garden_id;
    return null;
  elsif p_action = 'reset' then
    update public.garden_calendar_subscriptions set id = gen_random_uuid()
      where garden_id = p_garden_id returning * into subscription;
  end if;

  if subscription.id is null then return null; end if;
  return jsonb_build_object('id', subscription.id, 'statuses', subscription.statuses, 'activityTypes', subscription.activity_types);
end;
$$;

-- The feed: planned activities and completed work, as { name, events }.
-- Completed activities take the title and date of their record, which may
-- have been corrected; records that complete no activity are listed too.
create function public.read_garden_calendar_subscription(p_subscription_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with subscription as materialized (
    select s.garden_id, g.name, s.statuses, s.activity_types
    from public.garden_calendar_subscriptions s
    join public.gardens g on g.id = s.garden_id and g.owner_id = s.owner_id
    where s.id = p_subscription_id
  ), entries as (
    select 'task-' || a.id as id,
      case when a.status = 'completed' then coalesce(r.title, a.title) else a.title end as title,
      case when a.status = 'completed' then coalesce(r.record_date, a.completed_date) else a.planned_date end as day,
      greatest(a.updated_at, r.updated_at) as updated_at
    from subscription s
    join public.garden_activities a on a.garden_id = s.garden_id
    left join public.garden_records r on r.id = a.completion_record_id and r.garden_id = s.garden_id
    where a.status = any(s.statuses) and a.activity_type = any(s.activity_types)
      and (
        a.status = 'planned'
        or (r.id is not null and r.deleted_at is null)
        -- Work that leaves no record: seedbed stock and activities without changes.
        or (r.id is null and (
          a.activity_type in ('seedbed_sowing', 'seedbed_loss', 'seedbed_discard')
          or (a.activity_changes = '[]'::jsonb and a.green_manure_cut is null)
        ))
      )
    union all
    select 'event-' || r.id, r.title, coalesce((r.plant_outcome->>'occurredOn')::date, r.record_date),
      coalesce(r.updated_at, r.recorded_at)
    from subscription s
    join public.garden_records r on r.garden_id = s.garden_id
    where 'completed' = any(s.statuses) and r.deleted_at is null and not r.layout_only
      and (case when r.plant_outcome->>'kind' in ('picked', 'harvested') then 'harvest' else 'other' end) = any(s.activity_types)
      and not exists (
        select 1 from public.garden_activities a where a.garden_id = s.garden_id and a.completion_record_id = r.id
      )
  )
  select jsonb_build_object('name', s.name, 'events', coalesce(
    (select jsonb_agg(e order by e.day, e.id) from entries e), '[]'::jsonb
  )) from subscription s;
$$;

grant execute on function public.manage_garden_calendar_subscription(uuid, text, uuid, text[], text[]) to authenticated;
grant execute on function public.read_garden_calendar_subscription(uuid) to service_role;

commit;
