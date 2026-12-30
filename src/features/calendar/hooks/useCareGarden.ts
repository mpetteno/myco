/*
 * What the care to do is worked out from, for a screen under a garden's page that shows the care
 * of one planting: the garden as its latest record left it and its activities. Both are the
 * store's copies, which the garden's page reads and its saves keep; here they are only followed,
 * so the screen is drawn again when one of them changes and not when the page changes. Null
 * while the store has no work of the garden. See docs/activities.md, "Care after planting".
 */

import { keepPreviousData, useQuery } from '@tanstack/react-query';

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { latestRecorded } from '@/domain/records/records';
import type { CareGarden } from '@/features/calendar/types/careDue';
import { latestRecordQuery, workQuery } from '@/features/records/api/queries';
import { useToday } from '@/shared/hooks/useToday';

/** The garden `id` as last recorded, with its activities; its beds are none until that record is read. */
export function useCareGarden({ id, location }: Pick<SavedGarden, 'id' | 'location'>): CareGarden | null {
  const today = useToday();
  const work = useQuery({ ...workQuery(id), enabled: false }).data;
  const latest = work ? latestRecorded(work.records, today) : null;
  // While a newer record is read, the last one read stays.
  const record = useQuery({
    ...latestRecordQuery(id, latest?.id ?? '', latest?.version ?? 1),
    enabled: false,
    placeholderData: keepPreviousData,
  }).data;
  if (!work) return null;
  return { id, today, beds: (latest && record?.scene.beds) || [], location, activities: work.activities };
}
