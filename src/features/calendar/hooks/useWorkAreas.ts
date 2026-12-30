/*
 * The areas of the bed some work was done on, for the form of its materials: as the work was
 * planned, or as the garden is recorded when no draft planned it. Those of work that is done have
 * the numbers of the garden as recorded. The garden as recorded is the copy the workspace reads:
 * the latest record of the garden's work, so a newer record, or another day, is another answer.
 */

import { useQuery } from '@tanstack/react-query';

import type { ListedActivity } from '@/domain/activities/activities';
import type { NumberedArea } from '@/domain/activities/amendments';
import { bedAreas } from '@/domain/activities/preparationAmendments';
import { latestRecorded } from '@/domain/records/records';
import { latestRecordQuery, plannedAreasQuery, workQuery } from '@/features/records/api/queries';
import { useToday } from '@/shared/hooks/useToday';

/** The areas once they are read, or that they could not be. */
export type WorkAreas = {
  readonly areas: readonly NumberedArea[] | undefined;
  readonly failed: boolean;
  readonly retry: () => void;
};

/** Reads the areas of the bed of `activity`. */
export function useWorkAreas(activity: ListedActivity): WorkAreas {
  const today = useToday();
  const { gardenId, bedId } = activity;
  const planned = useQuery(plannedAreasQuery(activity));
  // Work still to do is on the areas its draft drew; any other asks the garden as recorded.
  const asksRecorded = planned.data !== undefined && (planned.data === null || activity.status === 'completed');
  const work = useQuery({ ...workQuery(gardenId), enabled: asksRecorded });
  const latest = work.data && latestRecorded(work.data.records, today);
  const record = useQuery({
    ...latestRecordQuery(gardenId, latest?.id ?? '', latest?.version ?? 1),
    enabled: asksRecorded && !!latest,
  });
  const reads = asksRecorded ? [planned, work, record] : [planned];
  const unread = reads.filter(({ data, isError, isFetching }) => data === undefined && isError && !isFetching);
  // A garden with nothing recorded yet has no areas to number.
  const recorded = latest === null ? [] : record.data && bedAreas(record.data.scene, bedId);
  return {
    areas: asksRecorded ? recorded && numberedAs(recorded, planned.data) : (planned.data ?? undefined),
    failed: unread.length > 0,
    retry: () => {
      for (const read of unread) void read.refetch();
    },
  };
}

// The areas planned with the numbers they have in the garden as recorded; the recorded ones when none were planned.
function numberedAs(
  recorded: readonly NumberedArea[],
  planned: readonly NumberedArea[] | null | undefined,
): readonly NumberedArea[] {
  const numbers = new Map(recorded.map((area) => [area.id, area.number]));
  return planned?.map((area) => ({ ...area, number: numbers.get(area.id) ?? area.number })) ?? recorded;
}
