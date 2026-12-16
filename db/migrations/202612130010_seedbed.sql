-- Seedbed: seedlings raised before they go into the beds.
--
-- Each event adds to or takes from the stock of one or more crops: a sowing,
-- a transplant into a bed, a loss or a discard. The stock of a crop on a day is
-- the running total of its events, and it may never go below zero.

create table public.garden_seedbed_events (
  id uuid primary key,
  garden_id uuid not null references public.gardens(id) on delete cascade,
  -- The activity that caused the event; one event per activity.
  activity_id uuid not null unique references public.garden_activities(id) on delete cascade,
  -- For a transplant, the record of the bed it went into. The event follows
  -- that record's date and deletion.
  record_id uuid unique references public.garden_records(id) on delete cascade,
  event_order bigint generated always as identity,
  event_date date not null check (event_date between date '0001-01-01' and date '9999-12-31'),
  kind text not null check (kind in ('seedbed_sowing', 'transplant', 'seedbed_loss', 'seedbed_discard')),
  notes text not null check (length(notes) <= 2000),
  -- [{ crop, sown, transplanted, lost, discarded, area? }]
  changes jsonb not null check (jsonb_typeof(changes) = 'array'),
  deleted_at timestamptz,
  constraint garden_seedbed_events_record check ((record_id is not null) = (kind = 'transplant'))
);
create index garden_seedbed_events_garden_idx on public.garden_seedbed_events(garden_id, event_order);

alter table public.garden_seedbed_events enable row level security;
create policy garden_seedbed_events_read on public.garden_seedbed_events for select to authenticated
  using (garden_id = any (array(select private.my_garden_ids())));
grant select on public.garden_seedbed_events to authenticated;

create function private.check_seedbed_balance(p_garden_id uuid) returns void
language plpgsql set search_path = '' as $$
begin
  if exists (
    select 1 from (
      select sum(delta) over (partition by crop order by event_date,event_order) as remaining
      from (
        select e.event_date,e.event_order,private.seedbed_crop_key(change->'crop') as crop,
          sum((change->>'sown')::bigint - (change->>'transplanted')::bigint
            - (change->>'lost')::bigint - (change->>'discarded')::bigint) as delta
        from public.garden_seedbed_events e
        cross join lateral jsonb_array_elements(e.changes) change
        where e.garden_id=p_garden_id and e.deleted_at is null
        group by e.event_date,e.event_order,private.seedbed_crop_key(change->'crop')
      ) totals
    ) balances where remaining < 0
  ) then raise exception 'This change exceeds the recorded seedbed balance on that date or a later date' using errcode='P4501'; end if;
end;
$$;

-- Correcting or deleting the record of a transplant moves its seedbed event.
create function private.sync_seedbed_transplant() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.record_date is not distinct from new.record_date and old.deleted_at is not distinct from new.deleted_at then
    return new;
  end if;
  update public.garden_seedbed_events set event_date = new.record_date, deleted_at = new.deleted_at
  where record_id = new.id;
  if found then perform private.check_seedbed_balance(new.garden_id); end if;
  return new;
end;
$$;
create trigger garden_records_sync_seedbed after update of record_date, deleted_at on public.garden_records
for each row execute function private.sync_seedbed_transplant();

-- Records seedlings lost or discarded. The request id becomes the id of the
-- completed activity and of its seedbed event.
create function public.record_garden_seedbed_adjustment(
  p_garden_id uuid, p_request_id uuid, p_kind text, p_date date, p_time_zone text, p_crop_key text, p_count bigint,
  p_title text, p_notes text
) returns public.garden_activities
language plpgsql security definer set search_path = '' as $$
declare
  garden public.gardens; activity public.garden_activities; plant jsonb; hash text;
begin
  garden := private.lock_garden(p_garden_id);
  if p_request_id is null or p_title is null or length(btrim(p_title)) not between 1 and 120
    or length(coalesce(p_notes, '')) > 2000 then
    raise exception 'Check the title and notes' using errcode = '22023';
  end if;
  if p_kind is null or p_kind not in ('seedbed_loss', 'seedbed_discard')
    or p_date is null or p_date not between date '0001-01-01' and date '9999-12-31'
    or p_count is null or p_count not between 1 and 2147483647 or p_crop_key is null then
    raise exception 'Check the seedbed crop, quantity and date' using errcode = 'P4502';
  end if;
  perform private.check_not_future(p_date, p_time_zone);
  hash := private.request_hash(jsonb_build_array('seedbed-adjustment', p_kind, p_date, p_crop_key, p_count,
    btrim(p_title), btrim(coalesce(p_notes, ''))));
  select * into activity from public.garden_activities where id = p_request_id for update;
  if found then
    if activity.garden_id <> garden.id then raise exception 'Activity unavailable' using errcode = '42501'; end if;
    if private.replayed(p_request_id, hash, activity.last_request_id, activity.last_request_actor,
      activity.last_request_hash) then return activity; end if;
    raise exception 'Activity changed' using errcode = '40001';
  end if;
  -- The crop as it was last sown, for the event's plant snapshot.
  select change->'crop' into plant from public.garden_seedbed_events e
    cross join lateral jsonb_array_elements(e.changes) change
    where e.garden_id = garden.id and e.deleted_at is null and e.event_date <= p_date
      and private.seedbed_crop_key(change->'crop') = p_crop_key
    order by e.event_date desc, e.event_order desc limit 1;
  if not found then
    raise exception 'No recorded sowing for this crop by the selected date' using errcode = 'P4501';
  end if;
  insert into public.garden_activities(id, garden_id, activity_type, planned_date, title, notes, status,
    completed_date, completed_notes, last_request_id, last_request_actor, last_request_hash)
  values (p_request_id, garden.id, p_kind, p_date, btrim(p_title), btrim(coalesce(p_notes, '')), 'completed',
    p_date, btrim(coalesce(p_notes, '')), p_request_id, (select auth.uid()), hash)
  returning * into activity;
  insert into public.garden_seedbed_events(id, garden_id, activity_id, event_date, kind, notes, changes)
  values (p_request_id, garden.id, activity.id, p_date, p_kind, btrim(coalesce(p_notes, '')),
    jsonb_build_array(jsonb_build_object('crop', plant, 'sown', 0, 'transplanted', 0,
      'lost', case when p_kind = 'seedbed_loss' then p_count else 0 end,
      'discarded', case when p_kind = 'seedbed_discard' then p_count else 0 end)));
  perform private.check_seedbed_balance(garden.id);
  return activity;
end;
$$;

grant execute on function
  public.record_garden_seedbed_adjustment(uuid, uuid, text, date, text, text, bigint, text, text)
to authenticated;
