/*
 * The crops in harvest season for the month or day a calendar shows. For each day it takes the
 * record in force (the latest up to that day, never later than today), loads its scene, takes
 * the reference catalogue from its shared query, and matches crops to the regional windows in
 * the browser: nothing is saved. See docs/activities.md, "Preparation, maintenance and harvest".
 */

import { useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import type { WorkEvent } from '@/domain/activities/workModel';
import { monthGridDates } from '@/domain/calendar/calendarMonth';
import { isoDay, monthNumberOf } from '@/domain/calendar/days';
import { harvestMatches, harvestMatchesInMonth, harvestSnapshotsByDay } from '@/domain/calendar/harvestModel';
import type { HarvestBed, HarvestMatch, SnapshotsByDay } from '@/domain/calendar/harvestModel';
import { regionalCalendar } from '@/domain/catalogue/plantingCalendar';
import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import type { GardenSummary } from '@/domain/gardens/gardenDocument';
import { dayKey, parseDay } from '@/domain/records/gardenHistory';
import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import { referenceQuery } from '@/features/catalogue/api/queries';
import { loadRecord } from '@/features/records/api/recordRepository';

// A store of loads, filled as the calendar asks; a new one starts for each user, visibility and
// list of records, which it keeps as its owner.
type HarvestCache = {
  owner: { userId: string; visible: boolean; events: readonly WorkEvent[] };
  references?: Promise<ReferenceData>;
  snapshots: Map<string, Promise<GardenEventSnapshot>>;
};

type Loaded = {
  cache: HarvestCache;
  requested: SnapshotsByDay;
  references?: ReferenceData;
  snapshots: Map<string, GardenEventSnapshot>;
  uncovered: readonly GardenSummary[];
  failed: boolean;
};

/** The harvests expected in the month or on the day shown. */
export type HarvestCalendar = {
  matches: readonly HarvestMatch[];
  counts: Map<string, number>;
  beds: Map<string, HarvestBed>;
  /** The month the matches cover; undefined when they are those of one day. */
  month: string | undefined;
  future: boolean;
  /** Gardens without a location, or in a region that has no planting calendar. */
  uncovered: readonly GardenSummary[];
  failed: boolean;
};

type HarvestDays = {
  byDay: Map<string, readonly HarvestMatch[]>;
  counts: Map<string, number>;
  beds: Map<string, HarvestBed>;
};

/** Today's day, read again every 30 seconds and when the window regains focus, while `visible`. */
export function useCalendarToday(visible: boolean): string {
  const [today, setToday] = useState(dayKey);
  useEffect(() => {
    if (!visible) return;
    const tick = () => setToday(dayKey());
    const timer = window.setInterval(tick, 30000);
    window.addEventListener('focus', tick);
    tick();
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', tick);
    };
  }, [visible]);
  return today;
}

export function useHarvestCalendar({
  userId,
  visible,
  gardens,
  events,
  month,
  day,
  today,
  bedKey,
  showMonth = true,
}: {
  userId: string;
  visible: boolean;
  gardens: readonly GardenSummary[];
  events: readonly WorkEvent[];
  month: string;
  day: string;
  today: string;
  bedKey?: string;
  showMonth?: boolean;
}): HarvestCalendar {
  const client = useQueryClient();
  const [loaded, setLoaded] = useState<Loaded>();
  const cache = useMemo(() => newCache({ userId, visible, events }), [userId, visible, events]);
  const singleDay = showMonth ? '' : day;
  const requested = useMemo(() => {
    const days = singleDay
      ? [singleDay]
      : monthGridDates(month)
          .map((date) => isoDay(date))
          .filter(parseDay);
    return harvestSnapshotsByDay(
      gardens.map((garden) => garden.id),
      events,
      days,
      today,
    );
  }, [gardens, events, month, today, singleDay]);

  const current = visible && loaded?.cache === cache && loaded.requested === requested ? loaded : undefined;
  const { byDay, counts, beds } = useMemo(
    () => harvestsByDay(current, gardens, requested, bedKey),
    [current, gardens, requested, bedKey],
  );
  const matches = useMemo(
    () => (day ? (byDay.get(day) ?? []) : harvestMatchesInMonth(byDay, month)),
    [byDay, day, month],
  );
  useEffect(() => {
    if (!visible || !gardens.length) return;
    let active = true;
    void loadHarvest(cache, { client, gardens, requested }).then((result) => {
      if (active) setLoaded({ cache, requested, ...result });
    });
    return () => {
      active = false;
    };
  }, [client, visible, gardens, requested, cache]);
  return {
    matches,
    counts,
    beds,
    month: day ? undefined : month,
    future: (day || `${month}-01`) > today,
    uncovered: current?.uncovered ?? [],
    failed: !!current?.failed,
  };
}

// The crops in season on each requested day, with every bed of the loaded records by key.
function harvestsByDay(
  current: Loaded | undefined,
  gardens: readonly GardenSummary[],
  requested: SnapshotsByDay,
  bedKey: string | undefined,
): HarvestDays {
  const byDay = new Map<string, readonly HarvestMatch[]>();
  const counts = new Map<string, number>();
  const beds = new Map<string, HarvestBed>();
  for (const snapshot of current?.snapshots.values() ?? []) {
    for (const { id, name } of snapshot.document.beds) {
      beds.set(`${snapshot.gardenId}:${id}`, { gardenId: snapshot.gardenId, id, name });
    }
  }
  if (!current?.references) return { byDay, counts, beds };
  const byId = new Map(gardens.map((garden) => [garden.id, garden]));
  const bySnapshotMonth = new Map<string, readonly HarvestMatch[]>();
  for (const [date, events] of requested) {
    const month = monthNumberOf(date);
    const daily: HarvestMatch[] = [];
    for (const event of events) {
      const snapshot = current.snapshots.get(event.id);
      if (!snapshot) continue;
      const key = `${event.id}:${month}`;
      let matches = bySnapshotMonth.get(key);
      if (!matches) {
        matches = onBed(harvestMatches(byId.get(event.gardenId)!, snapshot, month, current.references), bedKey);
        bySnapshotMonth.set(key, matches);
      }
      daily.push(...matches);
    }
    if (daily.length) {
      byDay.set(date, daily);
      counts.set(date, daily.length);
    }
  }
  return { byDay, counts, beds };
}

// The matches growing in one bed, keeping only that bed's locations; all of them without a bed.
function onBed(matches: readonly HarvestMatch[], bedKey: string | undefined): readonly HarvestMatch[] {
  if (!bedKey) return matches;
  return matches.flatMap((match) => {
    const locations = match.beds.filter((bed) => `${bed.gardenId}:${bed.id}` === bedKey);
    return locations.length ? [{ ...match, beds: locations }] : [];
  });
}

// Loads the records and the reference catalogue the requested days need, reusing the cache's loads.
async function loadHarvest(
  cache: HarvestCache,
  { client, gardens, requested }: { client: QueryClient; gardens: readonly GardenSummary[]; requested: SnapshotsByDay },
): Promise<Omit<Loaded, 'cache' | 'requested'>> {
  const unique = [...new Map([...requested.values()].flat().map((event) => [event.id, event])).values()];
  const snapshotRequests = unique.map((event) => cachedSnapshot(cache, event));
  if (gardens.some((garden) => garden.location)) cache.references ??= client.fetchQuery(referenceQuery);
  const [[reference], results] = await Promise.all([
    Promise.allSettled([cache.references]),
    Promise.allSettled(snapshotRequests),
  ]);
  const references = reference.status === 'fulfilled' ? reference.value : undefined;
  const uncovered = gardens.filter(
    (garden) => !garden.location || (references && !regionalCalendar(references, garden.location)),
  );
  const snapshots = new Map<string, GardenEventSnapshot>();
  for (const [index, result] of results.entries()) {
    const event = unique[index];
    if (
      result.status === 'fulfilled' &&
      result.value?.date === event.date &&
      (event.eventVersion === undefined || result.value.eventVersion === event.eventVersion)
    ) {
      snapshots.set(event.id, result.value);
    }
  }
  return {
    references,
    snapshots,
    uncovered,
    failed: reference.status === 'rejected' || snapshots.size < unique.length,
  };
}

// Made here and not in the hook's memo: the cache fills as records load, and each owner starts with an empty one.
function newCache(owner: HarvestCache['owner']): HarvestCache {
  return { owner, snapshots: new Map() };
}

function cachedSnapshot(cache: HarvestCache, event: WorkEvent): Promise<GardenEventSnapshot> {
  let snapshot = cache.snapshots.get(event.id);
  if (!snapshot) {
    snapshot = loadRecord(event.gardenId, event.id);
    cache.snapshots.set(event.id, snapshot);
  }
  return snapshot;
}
