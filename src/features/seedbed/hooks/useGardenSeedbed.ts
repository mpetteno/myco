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

/** The events once read. A copy being read again, or whose last read failed, may be out of date. */
export type GardenSeedbed = {
  readonly events: readonly SeedbedEvent[] | undefined;
  readonly reading: boolean;
  readonly failed: boolean;
};

/** The seedbed of `gardenId`, read only while `wanted`; a read another screen asked for tells how it goes all the same. */
export function useGardenSeedbed(gardenId: string, wanted: boolean): GardenSeedbed {
  const shown = useContext(ScreenShownScope);
  const read = useQuery({ ...seedbedQuery(gardenId), enabled: wanted && shown });
  return { events: read.data, reading: read.isFetching || (wanted && read.isPending), failed: read.isError };
}
