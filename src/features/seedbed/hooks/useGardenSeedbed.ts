/*
 * A garden's seedbed events, read through the seedbed's query when a screen needs them, so a
 * screen showing another garden's seedbed work shares one read of it. See docs/architecture.md,
 * "Loaded data".
 */

import { useQuery } from '@tanstack/react-query';

import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { seedbedQuery } from '@/features/seedbed/api/queries';

/** The events once read, and whether the read is still on its way. */
export type GardenSeedbed = { readonly events: readonly SeedbedEvent[] | undefined; readonly reading: boolean };

/** The seedbed of `gardenId`, read only while `wanted`. */
export function useGardenSeedbed(gardenId: string, wanted: boolean): GardenSeedbed {
  const read = useQuery({ ...seedbedQuery(gardenId), enabled: wanted });
  return { events: read.data, reading: read.isPending };
}
