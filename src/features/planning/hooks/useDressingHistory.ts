/*
 * What the garden's ground held before, for the base dressing of a plan: read from the garden's
 * work and records, and worked out once for each day asked for. A day reads every activity and
 * every record, so the answer is kept while the work, the records and the days stay the same:
 * tests/unit/planning/kept-dressings.test.mjs reads it from the compiled hook.
 */

import { useQuery } from '@tanstack/react-query';

import type { ListedActivity } from '@/domain/activities/activities';
import { dressingHistory } from '@/domain/activities/preparationAmendments';
import type { DressingHistory } from '@/domain/activities/preparationAmendments';
import type { RecordWithScene } from '@/domain/records/records';
import { workQuery } from '@/features/records/api/queries';
import { useGardenRecords } from '@/features/records/hooks/useGardenRecords';

/** The ground's history on the days asked for, and the reads behind it. */
export type DressingHistories = {
  /** By day; empty until the work and the records are read. */
  readonly byDay: ReadonlyMap<string, DressingHistory>;
  readonly failed: boolean;
  /** Reads again what could not be read. */
  readonly retry: () => void;
};

// What stands between two days of the text that lists them.
const DAY_BREAK = ' ';

/** The days as one text, which is the same value for the same days: what `useDressingHistory` takes. */
export const daysText = (days: readonly string[]): string => [...new Set(days)].sort().join(DAY_BREAK);

/** What the work and the records of a garden say of its ground on each day of `days` (`daysText`); nothing is read unless `enabled`. */
export function useDressingHistory(
  gardenId: string,
  days: string,
  { enabled }: { enabled: boolean },
): DressingHistories {
  const past = useGardenRecords(enabled ? gardenId : undefined);
  const work = useQuery({ ...workQuery(gardenId), enabled });
  const workFailed = work.data === undefined && work.isError && !work.isFetching;
  const activities = work.data?.activities;
  const byDay = historiesOn(activities, past.records, days);
  return {
    byDay,
    failed: past.loadFailed || workFailed,
    retry: () => {
      if (past.loadFailed) past.retry();
      if (workFailed) void work.refetch();
    },
  };
}

function historiesOn(
  activities: readonly ListedActivity[] | undefined,
  records: readonly RecordWithScene[] | undefined,
  days: string,
): ReadonlyMap<string, DressingHistory> {
  if (!activities || !records || !days) return new Map();
  return new Map(days.split(DAY_BREAK).map((day) => [day, dressingHistory(activities, records, day)]));
}
