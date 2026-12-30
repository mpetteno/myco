/*
 * Rebuilds the rows of a plan draft after the draft was saved. The review is asked again, and
 * the rows are rebuilt from it (utils/refreshedPlan.ts), then saved with the draft. A plan that
 * someone else changed is not rebuilt here but read again, with what was typed in it kept
 * (utils/keptEdits.ts).
 */

import { plantedCrop } from '@/domain/activities/cropSowing';
import {
  draftRowKey,
  editableSavedRows,
  manualDraftActivities,
  rowProposal,
} from '@/domain/activities/draftActivities';
import { draftProposals } from '@/domain/activities/draftProposals';
import type { DraftPlanState, PendingRefresh } from '@/features/planning/types/draftPlan';
import { typedPlan } from '@/features/planning/utils/keptEdits';
import { refreshedPlan } from '@/features/planning/utils/refreshedPlan';
import { reviewDraftActivities } from '@/features/records/api/activityRepository';
import type { TypedSowing } from '@/features/seedbed/types/typedSowing';
import { DataError, dataError, toDataError } from '@/shared/errors/dataError';

export type DraftRefresh = {
  /** Rebuilds the plan from a saved draft. A failure keeps what to retry from. */
  refreshSavedPlan: (next: PendingRefresh) => Promise<boolean>;
  /**
   * Reads the draft and its plan as they are now, and opens the plan anew with what was typed in it,
   * also in the dialog of `sowing` when it was open.
   */
  reloadPlan: (sowing?: TypedSowing) => Promise<void>;
};

/** Rebuilds the plan after a save. */
export function useDraftRefresh(plan: DraftPlanState): DraftRefresh {
  const { edit, fail } = plan;

  async function refreshPlan(refresh: PendingRefresh) {
    const { source: nextSource, removedKeys, focus, notice } = refresh;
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
      savedRows: plan.savedRows,
      seedbedChanges: plan.seedbedChanges,
      savedSeedbedLinks: plan.savedSeedbedLinks,
      cached: editableSavedRows(plan.stored.rows, nextReview).filter((row) => !removedKeys.has(draftRowKey(row))),
      newRow: plan.newRow,
    });
    if (focus)
      plan.focusAfterUpdate(
        rows.find(
          (row) =>
            row.bedId === focus.bedId &&
            row.areaId === focus.areaId &&
            focus.types.includes(row.activityType) &&
            (!focus.cropKey || [focus.cropKey, undefined].includes(plantedCrop(rowProposal(row)))),
        )?.id,
      );
    try {
      await plan.persistPlan(nextSource, rows);
    } catch (problem) {
      edit({ type: 'planRefreshed', reviewed: next, rows, baseline, notice });
      fail(problem);
      return false;
    }
    edit({ type: 'planRefreshed', reviewed: next, rows, notice });
    plan.clearFailure();
    return true;
  }

  async function refreshSavedPlan(next: PendingRefresh) {
    try {
      return await refreshPlan(next);
    } catch (problem) {
      const failure = toDataError(problem);
      // Against a draft or garden changed since, no retry succeeds: the plan has to be reloaded.
      fail(failure.kind === 'conflict' ? failure : dataError('planning.draftRefreshFailed'));
      return false;
    }
  }

  async function reloadPlan(sowing?: TypedSowing) {
    // The reload undoes the removals, so what was typed in a removed row comes back with it.
    const typed = typedPlan({
      ...plan,
      rows: [...plan.editedRows, ...plan.stagedRemovals.map(({ row }) => row)],
      storedManualRows: manualDraftActivities(plan.stored.rows, plan.source),
    });
    try {
      await plan.attempt(() => plan.reload(plan.source, { ...typed, sowing }));
    } catch (problem) {
      // The plan is still out of date, so its failure stays a conflict, in the words of what stopped the reload.
      const { messageKey, values } = toDataError(problem);
      fail(new DataError('conflict', { messageKey, values }));
    }
  }

  return { refreshSavedPlan, reloadPlan };
}
