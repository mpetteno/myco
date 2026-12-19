/*
 * Rebuilds the rows of a plan draft after the draft was saved. The review is asked again, and
 * the rows are rebuilt from it (utils/refreshedPlan.ts), then kept in this browser.
 */

import { activitySuggestions } from '@/domain/activities/activitySuggestions';
import { draftRowKey, editableSavedRows } from '@/domain/activities/plannerRows';
import type { Plan, RefreshContext } from '@/features/planning/types/planDraftTypes';
import { readDraftPlan } from '@/features/planning/utils/draftPlanStorage';
import { refreshedPlan } from '@/features/planning/utils/refreshedPlan';
import { reviewDraftActivities } from '@/features/records/api/activityRepository';
import { dataError } from '@/shared/errors/dataError';

export type DraftRefresh = {
  /** Rebuilds the plan from a saved draft. A failure keeps the context to retry from. */
  refreshSavedPlan: (next: RefreshContext) => Promise<boolean>;
};

/** Rebuilds the plan after a save. */
export function useDraftRefresh(plan: Plan): DraftRefresh {
  const { userId, edit, fail } = plan;

  async function refreshPlan(refresh: RefreshContext) {
    const { source: nextSource, removedKeys, focus } = refresh;
    const nextReview = await reviewDraftActivities(nextSource);
    const next = {
      source: nextSource,
      review: nextReview,
      proposals: activitySuggestions(nextSource.garden, nextReview),
    };
    const { rows, baseline } = refreshedPlan({
      refresh,
      next,
      proposals: plan.proposals,
      initialRows: plan.initialRows,
      seedbedChanges: plan.seedbedChanges,
      savedSeedbedLinks: plan.savedSeedbedLinks,
      activityFocus: plan.activityFocus,
      cached: editableSavedRows(readDraftPlan(userId, nextSource), nextReview).filter(
        (row) => !removedKeys.has(draftRowKey(row)),
      ),
      newRow: plan.newRow,
    });
    if (focus)
      plan.focusAfterUpdate(
        rows.find(
          (row) =>
            row.bedId === focus.bedId &&
            row.areaId === focus.areaId &&
            (row.activityType === 'transplant' || row.activityType === 'planting'),
        )?.id,
      );
    try {
      plan.persistPlan(nextSource, rows);
    } catch (problem) {
      edit({ type: 'planRefreshed', context: next, rows, baseline });
      fail(problem);
      return false;
    }
    edit({ type: 'planRefreshed', context: next, rows });
    plan.clearFailure();
    return true;
  }

  async function refreshSavedPlan(next: RefreshContext) {
    try {
      return await refreshPlan(next);
    } catch {
      fail(dataError('timeline.sowingRemovalRefreshFailed'));
      return false;
    }
  }

  return { refreshSavedPlan };
}
