-- Calendar sync: a private feed of a garden's work for calendar apps.
--
-- The owner of a garden can create one subscription. The feed address names the
-- subscription's feed id with a signature made from the project's signing key,
-- and the signature is the credential. Resetting replaces the feed id and so
-- revokes the old address. The calendar-sync Edge Function signs addresses and
-- reads the feed with the service role.
--
-- Its table is in the garden_tables migration.

-- The subscription of a garden the caller owns, or an empty row when it has
-- none. A change locks the garden, so changes to one feed run one at a time.
create function private.own_calendar_subscription(p_garden_id uuid, p_lock boolean)
returns public.garden_calendar_subscriptions
language plpgsql set search_path = '' as $$
declare
  garden public.gardens;
  subscription public.garden_calendar_subscriptions;
begin
  garden := case when p_lock then private.lock_garden(p_garden_id) else private.garden_for(p_garden_id) end;
  if garden.owner_id is distinct from (select auth.uid()) then
    raise exception 'Garden ownership required' using errcode = '42501';
  end if;
  select s.* into subscription from public.garden_calendar_subscriptions s where s.garden_id = garden.id;
  return subscription;
end;
$$;

-- What the app shows of a subscription: null when there is none.
create function private.calendar_subscription_json(subscription public.garden_calendar_subscriptions) returns jsonb
language sql immutable set search_path = '' as $$
  select case when subscription.feed_id is not null then jsonb_build_object(
    'feedId', subscription.feed_id, 'statuses', subscription.statuses,
    'activityTypes', subscription.activity_types) end
$$;

create function public.load_garden_calendar_subscription(p_garden_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  return private.calendar_subscription_json(private.own_calendar_subscription(p_garden_id, false));
end;
$$;

-- Creates the subscription, or changes its filters, at the feed id the caller loaded.
create function public.save_garden_calendar_subscription(
  p_garden_id uuid, p_expected_feed_id uuid, p_statuses text[], p_activity_types text[]
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  subscription public.garden_calendar_subscriptions := private.own_calendar_subscription(p_garden_id, true);
begin
  if subscription.feed_id is distinct from p_expected_feed_id then
    raise exception 'Calendar subscription changed' using errcode = '40001';
  end if;
  -- The table checks the same, but its refusal would not read as "invalid" to the Edge Function.
  if not private.valid_calendar_statuses(p_statuses) or not private.valid_calendar_activity_types(p_activity_types) then
    raise exception 'Choose valid calendar statuses and activity types' using errcode = '22023';
  end if;
  insert into public.garden_calendar_subscriptions (garden_id, owner_id, statuses, activity_types)
    values (p_garden_id, (select auth.uid()), p_statuses, p_activity_types)
    on conflict (garden_id) do update
      set statuses = excluded.statuses, activity_types = excluded.activity_types
    returning * into subscription;
  return private.calendar_subscription_json(subscription);
end;
$$;

-- Gives the subscription a new feed id, which revokes the old address. A reset
-- sent again finds the old address already replaced, and answers what is there now.
create function public.reset_garden_calendar_subscription(p_garden_id uuid, p_expected_feed_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  subscription public.garden_calendar_subscriptions := private.own_calendar_subscription(p_garden_id, true);
begin
  if subscription.feed_id = p_expected_feed_id then
    update public.garden_calendar_subscriptions set feed_id = gen_random_uuid()
      where garden_id = p_garden_id returning * into subscription;
  end if;
  return private.calendar_subscription_json(subscription);
end;
$$;

-- Removes the subscription, which revokes its address. A delete sent again is quiet.
create function public.delete_garden_calendar_subscription(p_garden_id uuid, p_expected_feed_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  subscription public.garden_calendar_subscriptions := private.own_calendar_subscription(p_garden_id, true);
begin
  if subscription.feed_id is null then return; end if;
  if subscription.feed_id is distinct from p_expected_feed_id then
    raise exception 'Calendar subscription changed' using errcode = '40001';
  end if;
  delete from public.garden_calendar_subscriptions where garden_id = p_garden_id;
end;
$$;

-- The feed: planned activities and completed work, as { name, events }, each event
-- { id, title, area_numbers, day, updated_at }: the numbers go where the title holds the
-- mark {#} (see the area_numbers migration). Completed activities take the title and date
-- of their record, which may have been corrected; records that complete no activity are
-- listed too.
create function public.read_garden_calendar_feed(p_feed_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with subscription as materialized (
    select s.garden_id, g.name, s.statuses, s.activity_types
    from public.garden_calendar_subscriptions s
    join public.gardens g on g.id = s.garden_id and g.owner_id = s.owner_id
    where s.feed_id = p_feed_id
  ), entries as (
    select 'task-' || a.id as id,
      case when a.status = 'completed' then coalesce(r.title, a.title) else a.title end as title,
      a.area_numbers,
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
    select 'event-' || r.id, r.title, r.area_numbers, coalesce((r.plant_outcome->>'occurredOn')::date, r.record_date),
      coalesce(r.updated_at, r.recorded_at)
    from subscription s
    join public.garden_records r on r.garden_id = s.garden_id
    where 'completed' = any(s.statuses) and r.deleted_at is null
      and (case when r.plant_outcome->>'kind' in ('picked', 'harvested') then 'harvest' else 'other' end) = any(s.activity_types)
      and not exists (
        select 1 from public.garden_activities a where a.garden_id = s.garden_id and a.completion_record_id = r.id
      )
  )
  select jsonb_build_object('name', s.name, 'events', coalesce(
    (select jsonb_agg(e order by e.day, e.id) from entries e), '[]'::jsonb
  )) from subscription s;
$$;

grant execute on function
  public.load_garden_calendar_subscription(uuid),
  public.save_garden_calendar_subscription(uuid, uuid, text[], text[]),
  public.reset_garden_calendar_subscription(uuid, uuid),
  public.delete_garden_calendar_subscription(uuid, uuid)
to authenticated;
grant execute on function public.read_garden_calendar_feed(uuid) to service_role;
