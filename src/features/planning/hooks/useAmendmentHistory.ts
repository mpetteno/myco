/*
 * The garden's recorded events, so that the amendments of a preparation can show what was spread
 * before. It reads the shared records of the garden, which keep the last events on screen while
 * they are read again: the suggestion and the amount typed in it stay.
 */

import { useGardenRecords } from '@/features/records/hooks/useGardenRecords';
import type { GardenRecordsState } from '@/features/records/hooks/useGardenRecords';

/** The garden's recorded events as the amendments read them: the last ones loaded, and the state of the load. */
export type AmendmentHistoryState = GardenRecordsState;

export function useAmendmentHistory(gardenId: string, revision: string, enabled: boolean): AmendmentHistoryState {
  return useGardenRecords(enabled ? gardenId : undefined, revision);
}
