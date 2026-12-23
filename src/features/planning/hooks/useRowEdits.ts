/*
 * Changes to the rows of a plan draft that stay on screen until the plan is saved or
 * scheduled. A row of a hidden activity joins the edited rows on its first change, and a
 * change to a green manure cut is copied onto the sowing that plans it.
 */

import type { DraftActivity } from '@/domain/activities/draftActivities';
import type { DraftPlanState } from '@/features/planning/types/draftPlan';

import type { DraftPlanner } from './plannerContext';

export type RowEdits = Pick<
  DraftPlanner,
  'clearTransplantDay' | 'addRow' | 'changeRow' | 'revealActivity' | 'stageRemoval'
> & { undoRemoval: (id: string) => void };

/** Edits the rows. */
export function useRowEdits(plan: DraftPlanState): RowEdits {
  const { edit, clearFailure, savedRows, hiddenRows, visibleRows, plannedRowsWithCuts, visibleIds } = plan;
  const { cardForItem, sowingCardForItem, stagedRemovals, openPlannerActivity, focusAfterUpdate } = plan;

  // A suggested row stays, without its date and positions; a row added for this day goes.
  function clearTransplantDay(row: DraftActivity) {
    if (row.proposal) {
      changeRow(row.id, { plannedDate: '', transplantBatch: undefined });
      return;
    }
    const kept = (rows: readonly DraftActivity[]) => rows.some((value) => value.id === row.id);
    edit({ type: 'rowDropped', row, stored: kept(savedRows) || kept(hiddenRows) });
  }

  function changeRow(id: string, change: Partial<DraftActivity>) {
    const cut = visibleRows.find((row) => row.id === id && row.cutParentId);
    const hidden =
      cardForItem.has(id) || sowingCardForItem.has(id) ? hiddenRows.find((row) => row.id === id) : undefined;
    edit({ type: 'rowChanged', id, change, hidden, cut });
  }

  function revealActivity(id: string, date?: string) {
    if (cardForItem.has(id) && (visibleIds.has(id) || plan.relatedById.has(id))) {
      openPlannerActivity(id);
      return;
    }
    const hidden = plannedRowsWithCuts.find((row) => row.id === id && !visibleIds.has(id));
    const parent = hidden?.cutParentId ? hiddenRows.find((row) => row.id === hidden.cutParentId) : hidden;
    if (parent) focusAfterUpdate(id);
    edit({ type: 'activityRevealed', id, parent, date });
    if (!parent) openPlannerActivity(id);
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
    revealActivity,
    stageRemoval,
    undoRemoval,
  };
}
