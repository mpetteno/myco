/*
 * The rows of a draft this browser keeps, read as the planner draws. The stored text is read on
 * each draw, so a write in another tab shows at the next one, and a write here draws again at
 * once; the rows are parsed again only when the text changes. See docs/activities.md,
 * "Schedule a draft".
 */

import { useSyncExternalStore } from 'react';

import type { DraftSource } from '@/domain/activities/gardenTimeline';
import type { SavedPlanRow } from '@/domain/activities/plannerRows';
import { parsedDraftPlan, savedDraftPlanText, subscribeDraftPlans } from '@/features/planning/utils/draftPlanStorage';

export function useSavedDraftPlan(userId: string, source: DraftSource): readonly SavedPlanRow[] {
  const text = useSyncExternalStore(subscribeDraftPlans, () => savedDraftPlanText(userId, source));
  return parsedDraftPlan(text);
}
