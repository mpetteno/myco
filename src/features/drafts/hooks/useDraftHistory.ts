/*
 * The recorded ground a draft's History panel shows: the latest record and the crops recorded
 * on the ground now and before, read from the garden's shared records while the panel's screen
 * shows. utils/draftHistory.ts describes a piece of it. See docs/history.md, "Drafts: design and
 * schedule".
 */

import { useMemo } from 'react';

import { latestRecorded } from '@/domain/activities/gardenTimeline';
import { groundHistory } from '@/domain/advice/groundHistory';
import type { LayoutsRead, RecordedGround } from '@/features/drafts/types/historyPanel';
import { useGardenRecords } from '@/features/records/hooks/useGardenRecords';

/** The recorded ground of a garden; `ground` is undefined while it loads and when loading failed. */
export type DraftHistory = { ground: RecordedGround | undefined; error: boolean; retry: () => void };

/** The recorded ground of the garden, read from its shared records while the panel's screen shows. */
export function useDraftHistory({ gardenId, shown, markedAt }: LayoutsRead, today: string): DraftHistory {
  const records = useGardenRecords(shown ? gardenId : undefined, markedAt);
  const snapshots = records.records;
  // Kept by hand: it reads every record of the garden.
  const ground = useMemo(() => {
    if (!snapshots) return undefined;
    try {
      const latest = latestRecorded(snapshots, today);
      const observations = groundHistory(snapshots, today);
      return {
        latest,
        current: observations.filter((value) => !value.endedAt),
        previous: observations.filter((value) => value.endedAt),
      };
    } catch {
      return undefined;
    }
  }, [snapshots, today]);
  return { ground, error: records.error || (snapshots !== undefined && !ground), retry: records.retry };
}
