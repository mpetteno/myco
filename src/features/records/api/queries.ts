/*
 * The keys and queries of a garden's recorded history. One query holds every record of a
 * garden, so the screens that read the history share one copy and one read.
 * See docs/architecture.md, "Loaded data".
 */

import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import type { Query } from '@/shared/types/query';

import { loadRecords } from './recordRepository';

/** The key of every record of a garden. */
export const recordsKey = (gardenId: string) => ['garden', gardenId, 'records'] as const;

/** Every record of a garden, oldest first. */
export const recordsQuery = (gardenId: string): Query<GardenEventSnapshot[]> => ({
  queryKey: recordsKey(gardenId),
  queryFn: () => loadRecords(gardenId),
});
