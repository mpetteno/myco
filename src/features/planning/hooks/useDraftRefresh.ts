/*
 * Rebuilds the rows of a plan draft after the draft was saved. The review is asked again, and
 * the rows are rebuilt from it (utils/refreshedPlan.ts), then saved with the draft.
 */

import { draftRowKey, editableSavedRows } from '@/domain/activities/draftActivities';
import { draftProposals } from '@/domain/activities/draftProposals';
import type { DraftPlanState, PendingRefresh } from '@/features/planning/types/draftPlan';
import { refreshedPlan } from '@/features/planning/utils/refreshedPlan';
import { reviewDraftActivities } from '@/features/records/api/activityRepository';
import { dataError } from '@/shared/errors/dataError';

export type DraftRefresh = {
  /** Rebuilds the plan from a saved draft. A failure keeps the context to retry from. */
  refreshSavedPlan: (next: PendingRefresh) => Promise<boolean>;
};

/** Rebuilds the plan after a save. */
export function useDraftRefresh(plan: DraftPlanState): DraftRefresh {
  const { edit, fail } = plan;

  async function refreshPlan(refresh: PendingRefresh) {
    const { source: nextSource, removedKeys, focus } = refresh;
    const nextReview = await reviewDraftActivities(nextSource);
    const next = {
      source: nextSource,
      review: nextReview,
      proposals: draftProposals(nextSource.garden, nextReview),
    };
    const { rows, baseline } = refreshedPlan({
      refresh,
      next,
      proposals: plan.proposals,
      initialRows: plan.initialRows,
      seedbedChanges: plan.seedbedChanges,
      savedSeedbedLinks: plan.savedSeedbedLinks,
      activityFocus: plan.activityFocus,
      cached: editableSavedRows(plan.stored.rows, nextReview).filter((row) => !removedKeys.has(draftRowKey(row))),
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
      await plan.persistPlan(nextSource, rows);
    } catch (problem) {
      edit({ type: 'planRefreshed', context: next, rows, baseline });
      fail(problem);
      return false;
    }
    edit({ type: 'planRefreshed', context: next, rows });
    plan.clearFailure();
    return true;
  }

  async function refreshSavedPlan(next: PendingRefresh) {
    try {
      return await refreshPlan(next);
    } catch {
      fail(dataError('timeline.sowingRemovalRefreshFailed'));
      return false;
    }
  }

  return { refreshSavedPlan };
}
