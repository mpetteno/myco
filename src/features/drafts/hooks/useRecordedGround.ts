/*
 * The recorded ground a draft's History panel shows: the latest record and the crops recorded
 * on the ground now and before, read from the garden's shared records while the panel's screen
 * shows. utils/groundSummary.ts describes a piece of it. See docs/actual-state.md, "Drafts: design and
 * schedule".
 */

import { useMemo } from 'react';

import { groundHistory } from '@/domain/advice/groundHistory';
import { latestRecorded } from '@/domain/records/records';
import type { LayoutsRead, RecordedGround } from '@/features/drafts/types/historyPanel';
import { useGardenRecords } from '@/features/records/hooks/useGardenRecords';

/** The recorded ground of a garden; `ground` is undefined while it loads and when loading failed. */
export type RecordedGroundLoad = { ground: RecordedGround | undefined; loadFailed: boolean; retry: () => void };

/** The recorded ground of the garden, read from its shared records while the panel's screen shows. */
export function useRecordedGround({ gardenId, shown, markedAt }: LayoutsRead, today: string): RecordedGroundLoad {
  const read = useGardenRecords(shown ? gardenId : undefined, { markedAt });
  const { records } = read;
  // Kept by hand: it reads every record of the garden.
  const ground = useMemo(() => {
    if (!records) return undefined;
    try {
      const latest = latestRecorded(records, today);
      const observations = groundHistory(records, today);
      return {
        latest,
        current: observations.filter((value) => !value.endedAt),
        previous: observations.filter((value) => value.endedAt),
      };
    } catch {
      return undefined;
    }
  }, [records, today]);
  return { ground, loadFailed: read.loadFailed || (records !== undefined && !ground), retry: read.retry };
}
