/*
 * The crops in harvest season for the month or day a calendar shows. For each day it takes the
 * record in force (the latest up to that day, never later than today), loads its scene, takes
 * the reference catalogue from its shared query, and matches crops to the regional windows in
 * the browser: nothing is saved. See docs/activities.md, "Preparation, maintenance and harvest".
 */

import { useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import { monthGridDates } from '@/domain/calendar/calendarMonth';
import { gardenBedKey } from '@/domain/calendar/gardenBedKey';
import { harvestMatches, harvestMatchesInMonth, harvestRecordsByDay } from '@/domain/calendar/harvestSeason';
import type { HarvestBed, HarvestMatch, RecordsByDay } from '@/domain/calendar/harvestSeason';
import { regionalCalendar } from '@/domain/catalogue/plantingCalendar';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { GardenListItem } from '@/domain/gardens/gardenDocument';
import type { ListedRecord, RecordWithScene } from '@/domain/records/records';
import { fetchWithPlantCatalogue, referenceRead } from '@/features/catalogue/api/queries';
import { loadRecord } from '@/features/records/api/recordRepository';
import { useSignedInUser } from '@/shared/account/SessionProvider';
import { utcDay, monthNumberOf, monthStart, parseDay } from '@/shared/units/days';

// A store of loads, filled as the calendar asks; a new one starts for each user, visibility and
// list of records, which it keeps as its owner.
type HarvestCache = {
  owner: { userId: string; visible: boolean; records: readonly ListedRecord[] };
  references?: Promise<ReferenceTablesWithCrops>;
  records: Map<string, Promise<RecordWithScene>>;
};

type Loaded = {
  cache: HarvestCache;
  requested: RecordsByDay;
  references?: ReferenceTablesWithCrops;
  records: Map<string, RecordWithScene>;
  uncovered: readonly GardenListItem[];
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
  uncovered: readonly GardenListItem[];
  failed: boolean;
};

type HarvestDays = {
  byDay: Map<string, readonly HarvestMatch[]>;
  counts: Map<string, number>;
  beds: Map<string, HarvestBed>;
};

export function useHarvestCalendar({
  visible,
  gardens,
  records,
  month,
  day,
  today,
  bedKey,
  span = 'month',
}: {
  visible: boolean;
  gardens: readonly GardenListItem[];
  records: readonly ListedRecord[];
  month: string;
  day: string;
  today: string;
  bedKey?: string;
  /** Whether it reads the harvests of the whole month, or of the day alone. */
  span?: 'month' | 'day';
}): HarvestCalendar {
  const client = useQueryClient();
  const userId = useSignedInUser().id;
  const [loaded, setLoaded] = useState<Loaded>();
  // Kept by hand: one cache for each person, view and set of records; a new one reads every record again.
  const cache = useMemo(() => newCache({ userId, visible, records }), [userId, visible, records]);
  const singleDay = span === 'month' ? '' : day;
  // Kept by hand: the read's effect and the answer it keeps are matched by this value.
  const requested = useMemo(() => {
    const days = singleDay
      ? [singleDay]
      : monthGridDates(month)
          .map((date) => utcDay(date))
          .filter(parseDay);
    return harvestRecordsByDay(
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
    future: (day || monthStart(month)) > today,
    uncovered: current?.uncovered ?? [],
    failed: !!current?.failed,
  };
}

// The crops in season on each requested day, with every bed of the loaded records by key.
function harvestsByDay(
  current: Loaded | undefined,
  gardens: readonly GardenListItem[],
  requested: RecordsByDay,
  bedKey: string | undefined,
): HarvestDays {
  const byDay = new Map<string, readonly HarvestMatch[]>();
  const counts = new Map<string, number>();
  const beds = new Map<string, HarvestBed>();
  for (const record of current?.records.values() ?? []) {
    for (const { id, name } of record.scene.beds) {
      beds.set(gardenBedKey(record.gardenId, id), { gardenId: record.gardenId, id, name });
    }
  }
  if (!current?.references) return { byDay, counts, beds };
  const byId = new Map(gardens.map((garden) => [garden.id, garden]));
  const byRecordMonth = new Map<string, readonly HarvestMatch[]>();
  for (const [date, records] of requested) {
    const month = monthNumberOf(date);
    const daily: HarvestMatch[] = [];
    for (const listed of records) {
      const record = current.records.get(listed.id),
        garden = byId.get(listed.gardenId);
      if (!record || !garden) continue;
      const key = `${record.id}:${month}`;
      let matches = byRecordMonth.get(key);
      if (!matches) {
        matches = onBed(harvestMatches(garden, record, month, current.references), bedKey);
        byRecordMonth.set(key, matches);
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
    const locations = match.beds.filter((bed) => gardenBedKey(bed.gardenId, bed.id) === bedKey);
    return locations.length ? [{ ...match, beds: locations }] : [];
  });
}

// Loads the records and the reference catalogue the requested days need, reusing the cache's loads.
async function loadHarvest(
  cache: HarvestCache,
  { client, gardens, requested }: { client: QueryClient; gardens: readonly GardenListItem[]; requested: RecordsByDay },
): Promise<Omit<Loaded, 'cache' | 'requested'>> {
  const unique = [...new Map([...requested.values()].flat().map((record) => [record.id, record])).values()];
  const recordRequests = unique.map((record) => cachedRecord(cache, record));
  if (gardens.some((garden) => garden.location)) cache.references ??= fetchWithPlantCatalogue(client, referenceRead);
  const [[reference], results] = await Promise.all([
    Promise.allSettled([cache.references]),
    Promise.allSettled(recordRequests),
  ]);
  const references = reference.status === 'fulfilled' ? reference.value : undefined;
  const uncovered = gardens.filter(
    (garden) => !garden.location || (references && !regionalCalendar(references, garden.location)),
  );
  const records = new Map<string, RecordWithScene>();
  for (const [index, result] of results.entries()) {
    const record = unique[index];
    if (
      result.status === 'fulfilled' &&
      result.value?.date === record.date &&
      result.value.version === record.version
    ) {
      records.set(record.id, result.value);
    }
  }
  return {
    references,
    records,
    uncovered,
    failed: reference.status === 'rejected' || records.size < unique.length,
  };
}

// Made here and not in the hook's memo: the cache fills as records load, and each owner starts with an empty one.
function newCache(owner: HarvestCache['owner']): HarvestCache {
  return { owner, records: new Map() };
}

function cachedRecord(cache: HarvestCache, listed: ListedRecord): Promise<RecordWithScene> {
  let record = cache.records.get(listed.id);
  if (!record) {
    record = loadRecord(listed.gardenId, listed.id);
    cache.records.set(listed.id, record);
  }
  return record;
}
