/*
 * Every record of a garden, read through the shared query: read again when the window gets its
 * focus back and the records are older than a minute, on retry, and when they were marked out of
 * date (the garden workspace marks them when the records it lists change). A hidden screen reads
 * nothing and catches up when it is shown. A read that is made again, or fails, keeps the last
 * records on screen; a failure shows when there is nothing to show. See docs/architecture.md,
 * "Loaded data".
 */

import { useQuery } from '@tanstack/react-query';
import { useContext } from 'react';

import type { RecordWithScene } from '@/domain/records/records';
import { recordsQuery } from '@/features/records/api/queries';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';

/** The garden's records as a screen reads them: the last ones loaded, and the state of the read. */
export type GardenRecordsState = {
  records: readonly RecordWithScene[] | undefined;
  /** No answer has come yet. */
  loading: boolean;
  /** The read failed, and there is nothing to show. */
  loadFailed: boolean;
  retry: () => void;
};

type GardenRecordsOptions = {
  /** While false nothing is read, and the records read before stay. */
  enabled?: boolean;
};

/** The records of `gardenId`; nothing is read while it is undefined. */
export function useGardenRecords(
  gardenId: string | undefined,
  { enabled = true }: GardenRecordsOptions = {},
): GardenRecordsState {
  const reading = gardenId !== undefined && enabled;
  const shown = useContext(ScreenShownScope);
  const { data, isPending, isError, refetch } = useQuery({
    ...recordsQuery(gardenId ?? ''),
    enabled: reading && shown,
  });
  return {
    records: data,
    loading: reading && isPending,
    loadFailed: isError && data === undefined,
    retry: () => void refetch(),
  };
}
