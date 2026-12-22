/*
 * The key and query of a composter's fill readings up to an inspected day, read a page at a time
 * from the latest: the fill form and its history. See docs/architecture.md, "Loaded data".
 */

import type { FillPage } from '@/features/composters/types/composterReadings';
import type { PagedQuery } from '@/shared/types/query';

import { loadComposterReadings } from './composterRepository';

/** The key of a composter's fill readings up to `day`. */
export const composterReadingsKey = (gardenId: string, binId: string, day: string) =>
  ['garden', gardenId, 'composter', binId, 'fill', day] as const;

/**
 * A composter's fill readings up to `day`, the latest first. A page goes on from the oldest
 * reading of the page before it, while that page says more are left.
 */
export const composterReadingsQuery = (
  gardenId: string,
  binId: string,
  day: string,
): PagedQuery<FillPage, number | undefined> => ({
  queryKey: composterReadingsKey(gardenId, binId, day),
  queryFn: ({ pageParam }) => loadComposterReadings(gardenId, binId, day, pageParam),
  initialPageParam: undefined,
  getNextPageParam: (last) => (last.hasMore ? last.readings.at(-1)?.order : undefined),
});
