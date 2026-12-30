/*
 * The key and query of a garden's seedbed: the events that sowed, moved, lost or discarded its
 * plants, read by the garden workspace. See docs/architecture.md, "Loaded data".
 */

import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import type { Query } from '@/shared/types/query';

import { loadRecordedSeedbed } from './recordedSeedbedRepository';

/** The key of a garden's seedbed events. */
export const seedbedKey = (gardenId: string) => ['garden', gardenId, 'seedbed'] as const;

/** A garden's seedbed events, in the order they were recorded. */
export const seedbedQuery = (gardenId: string): Query<SeedbedEvent[]> => ({
  queryKey: seedbedKey(gardenId),
  queryFn: () => loadRecordedSeedbed(gardenId),
});
