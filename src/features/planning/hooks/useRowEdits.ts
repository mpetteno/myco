/*
 * Changes to the rows of a plan draft that stay on screen until the plan is saved or
 * scheduled. A change to a green manure cut is copied onto the sowing that plans it.
 */

import type { DraftActivity } from '@/domain/activities/draftActivities';
import type { DraftPlanState } from '@/features/planning/types/draftPlan';

import type { DraftPlanner } from './plannerContext';

export type RowEdits = Pick<DraftPlanner, 'clearTransplantDay' | 'addRow' | 'changeRow' | 'stageRemoval'> & {
  undoRemoval: (id: string) => void;
};

/** Edits the rows. */
export function useRowEdits(plan: DraftPlanState): RowEdits {
  const { edit, clearFailure, savedRows, rowsWithCuts, stagedRemovals, focusAfterUpdate } = plan;

  // A suggested row stays, without its date and positions; a row added for this day goes.
  function clearTransplantDay(row: DraftActivity) {
    if (row.proposal) {
      changeRow(row.id, { plannedDate: '', transplantBatch: undefined });
      return;
    }
    edit({ type: 'rowDropped', row, stored: savedRows.some((value) => value.id === row.id) });
  }

  function changeRow(id: string, change: Partial<DraftActivity>) {
    const cut = rowsWithCuts.find((row) => row.id === id && row.cutParentId);
    edit({ type: 'rowChanged', id, change, cut });
  }

  function stageRemoval(row: DraftActivity, { positionsOnly = false }: { positionsOnly?: boolean } = {}) {
    focusAfterUpdate(plan.removalReviewId);
    edit({ type: 'removalStaged', removal: { row, positionsOnly } });
    clearFailure();
  }

  function undoRemoval(id: string) {
    const removal = stagedRemovals.find((value) => value.row.id === id);
    if (!removal) return;
    focusAfterUpdate(removal.row.id);
    edit({ type: 'removalUndone', id });
    clearFailure();
  }

  return {
    clearTransplantDay,
    addRow: (row) => edit({ type: 'rowAdded', row }),
    changeRow,
    stageRemoval,
    undoRemoval,
  };
}
