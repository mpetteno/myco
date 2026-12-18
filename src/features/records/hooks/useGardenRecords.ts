/*
 * Every record of a garden, read through the shared query: read again when the window gets its
 * focus back and the records are older than a minute, on retry, and when a save marked them
 * (the garden workspace's saves and refreshes do). A hidden screen reads nothing and catches up
 * when it is shown. A read that is made again, or fails, keeps the last records on screen.
 * See docs/architecture.md, "Loaded data".
 */

import { useQuery } from '@tanstack/react-query';
import { useContext } from 'react';

import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import { recordsQuery } from '@/features/records/api/queries';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';

/** The garden's records as a screen reads them: the last ones loaded, and the state of the read. */
export type GardenRecordsState = {
  events: readonly GardenEventSnapshot[] | undefined;
  /** No answer has come yet. */
  loading: boolean;
  /** The read failed and there is nothing to show. */
  error: boolean;
  retry: () => void;
};

/** The records of `gardenId`; nothing is read while it is undefined. */
export function useGardenRecords(gardenId: string | undefined): GardenRecordsState {
  const shown = useContext(ScreenShownScope);
  const { data, isPending, isError, refetch } = useQuery({
    ...recordsQuery(gardenId ?? ''),
    enabled: gardenId !== undefined && shown,
  });
  return {
    events: data,
    loading: gardenId !== undefined && isPending,
    error: isError && data === undefined,
    retry: () => void refetch(),
  };
}
