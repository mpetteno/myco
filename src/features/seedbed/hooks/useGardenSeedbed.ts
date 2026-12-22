/*
 * A garden's seedbed events, read through the seedbed's query when a screen needs them and is
 * shown, so a screen showing another garden's seedbed work shares one read of it. See
 * docs/architecture.md, "Loaded data".
 */

import { useQuery } from '@tanstack/react-query';
import { useContext } from 'react';

import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { seedbedQuery } from '@/features/seedbed/api/queries';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';

/** The events once read, and whether they are wanted and not read yet. */
export type GardenSeedbed = { readonly events: readonly SeedbedEvent[] | undefined; readonly reading: boolean };

/** The seedbed of `gardenId`, read only while `wanted`. */
export function useGardenSeedbed(gardenId: string, wanted: boolean): GardenSeedbed {
  const shown = useContext(ScreenShownScope);
  const read = useQuery({ ...seedbedQuery(gardenId), enabled: wanted && shown });
  return { events: read.data, reading: wanted && read.isPending };
}
