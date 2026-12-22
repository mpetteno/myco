/*
 * The crops in harvest season for the month or day a calendar shows. For each day it takes the
 * record in force (the latest up to that day, never later than today), loads its scene, takes
 * the reference catalogue from its shared query, and matches crops to the regional windows in
 * the browser: nothing is saved. See docs/activities.md, "Preparation, maintenance and harvest".
 */

import { useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import type { ListedRecord } from '@/domain/activities/activities';
import { monthGridDates } from '@/domain/calendar/calendarMonth';
import { harvestMatches, harvestMatchesInMonth, harvestSnapshotsByDay } from '@/domain/calendar/harvestModel';
import type { HarvestBed, HarvestMatch, SnapshotsByDay } from '@/domain/calendar/harvestModel';
import { regionalCalendar } from '@/domain/catalogue/plantingCalendar';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceModel';
import type { GardenSummary } from '@/domain/gardens/gardenDocument';
import type { RecordWithScene } from '@/domain/records/records';
import { fetchWithPlantCatalogue, referenceRead } from '@/features/catalogue/api/queries';
import { loadRecord } from '@/features/records/api/recordRepository';
import { utcDay, monthNumberOf, parseDay } from '@/shared/units/days';

// A store of loads, filled as the calendar asks; a new one starts for each user, visibility and
// list of records, which it keeps as its owner.
type HarvestCache = {
  owner: { userId: string; visible: boolean; records: readonly ListedRecord[] };
  references?: Promise<ReferenceTablesWithCrops>;
  snapshots: Map<string, Promise<RecordWithScene>>;
};

type Loaded = {
  cache: HarvestCache;
  requested: SnapshotsByDay;
  references?: ReferenceTablesWithCrops;
  snapshots: Map<string, RecordWithScene>;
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

export function useHarvestCalendar({
  userId,
  visible,
  gardens,
  records,
  month,
  day,
  today,
  bedKey,
  showMonth = true,
}: {
  userId: string;
  visible: boolean;
  gardens: readonly GardenSummary[];
  records: readonly ListedRecord[];
  month: string;
  day: string;
  today: string;
  bedKey?: string;
  showMonth?: boolean;
}): HarvestCalendar {
  const client = useQueryClient();
  const [loaded, setLoaded] = useState<Loaded>();
  // Kept by hand: one cache for each person, view and set of records; a new one reads every snapshot again.
  const cache = useMemo(() => newCache({ userId, visible, records }), [userId, visible, records]);
  const singleDay = showMonth ? '' : day;
  // Kept by hand: the read's effect and the answer it keeps are matched by this value.
  const requested = useMemo(() => {
    const days = singleDay
      ? [singleDay]
      : monthGridDates(month)
          .map((date) => utcDay(date))
          .filter(parseDay);
    return harvestSnapshotsByDay(
      gardens.map((garden) => garden.id),
      records,
      days,
      today,
    );
  }, [gardens, records, month, today, singleDay]);

  const current = visible && loaded?.cache === cache && loaded.requested === requested ? loaded : undefined;
  // Kept by hand: it matches every recorded crop with the harvest windows of the days asked for.
  const { byDay, counts, beds } = useMemo(
    () => harvestsByDay(current, gardens, requested, bedKey),
    [current, gardens, requested, bedKey],
  );
  const matches = day ? (byDay.get(day) ?? []) : harvestMatchesInMonth(byDay, month);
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
    for (const { id, name } of snapshot.scene.beds) {
      beds.set(`${snapshot.gardenId}:${id}`, { gardenId: snapshot.gardenId, id, name });
    }
  }
  if (!current?.references) return { byDay, counts, beds };
  const byId = new Map(gardens.map((garden) => [garden.id, garden]));
  const bySnapshotMonth = new Map<string, readonly HarvestMatch[]>();
  for (const [date, records] of requested) {
    const month = monthNumberOf(date);
    const daily: HarvestMatch[] = [];
    for (const record of records) {
      const snapshot = current.snapshots.get(record.id),
        garden = byId.get(record.gardenId);
      if (!snapshot || !garden) continue;
      const key = `${record.id}:${month}`;
      let matches = bySnapshotMonth.get(key);
      if (!matches) {
        matches = onBed(harvestMatches(garden, snapshot, month, current.references), bedKey);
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
  const unique = [...new Map([...requested.values()].flat().map((record) => [record.id, record])).values()];
  const snapshotRequests = unique.map((record) => cachedSnapshot(cache, record));
  if (gardens.some((garden) => garden.location)) cache.references ??= fetchWithPlantCatalogue(client, referenceRead);
  const [[reference], results] = await Promise.all([
    Promise.allSettled([cache.references]),
    Promise.allSettled(snapshotRequests),
  ]);
  const references = reference.status === 'fulfilled' ? reference.value : undefined;
  const uncovered = gardens.filter(
    (garden) => !garden.location || (references && !regionalCalendar(references, garden.location)),
  );
  const snapshots = new Map<string, RecordWithScene>();
  for (const [index, result] of results.entries()) {
    const record = unique[index];
    if (
      result.status === 'fulfilled' &&
      result.value?.date === record.date &&
      result.value.version === record.version
    ) {
      snapshots.set(record.id, result.value);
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

function cachedSnapshot(cache: HarvestCache, record: ListedRecord): Promise<RecordWithScene> {
  let snapshot = cache.snapshots.get(record.id);
  if (!snapshot) {
    snapshot = loadRecord(record.gardenId, record.id);
    cache.snapshots.set(record.id, snapshot);
  }
  return snapshot;
}
