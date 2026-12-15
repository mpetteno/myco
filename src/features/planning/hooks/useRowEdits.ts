/*
 * Changes to the rows of a plan draft that stay in the browser until the plan is saved or
 * scheduled. A row of a hidden activity joins the edited rows on its first change, and a
 * change to a green manure cut is copied onto the sowing that plans it.
 */

import { draftRowKey, savedRow } from '@/domain/activities/plannerRows';
import type { PlannerRow } from '@/domain/activities/plannerRows';
import type { SeedbedLink } from '@/domain/seedbed/seedbed';
import { seedbedLinkKey } from '@/domain/seedbed/seedbed';
import type { Plan } from '@/features/planning/types/planDraftTypes';

import type { Planner } from './plannerContext';

export type RowEdits = Pick<
  Planner,
  'overrideSowingCount' | 'clearTransplantDay' | 'addRow' | 'changeRow' | 'revealActivity' | 'stageRemoval'
> & { undoRemoval: (id: string) => void };

/** Edits the rows. */
export function useRowEdits(plan: Plan): RowEdits {
  const { setRows, setInitialRows, setSeedbedChanges, setSaved, setError, setActivityStatus, setUnplannedTitle } = plan;
  const { initialRows, hiddenRows, visibleRows, allRows, visibleIds, cardForItem, sowingCardForItem } = plan;
  const { stagedRemovals, setStagedRemovals, openPlannerActivity, focusAfterUpdate } = plan;

  function overrideSowingCount(link: SeedbedLink, sowCount?: number) {
    const key = seedbedLinkKey(link);
    setSeedbedChanges((current) => {
      const change = current.get(key);
      return new Map(current).set(key, {
        ...(change ?? { countOnly: true }),
        link: { ...(change?.link ?? link), sowCount },
      });
    });
    setSaved(false);
    setError('');
  }

  // A suggested row stays, without its date and positions; a row added for this day goes.
  function clearTransplantDay(row: PlannerRow) {
    if (row.suggestion) {
      changeRow(row.id, { plannedDate: '', transplantBatch: undefined });
      return;
    }
    setRows((current) => current.filter((value) => value.id !== row.id));
    if (initialRows.some((value) => value.id === row.id) || hiddenRows.some((value) => value.id === row.id))
      plan.setRemovedLocalBatches((current) => new Set([...current, draftRowKey(savedRow(row))]));
    setSaved(false);
  }
  const addRow = (row: PlannerRow) => setRows((current) => [...current, row]);
  function changeRow(id: string, change: Partial<PlannerRow>) {
    setSaved(false);
    setActivityStatus('');
    setUnplannedTitle('');
    const cut = visibleRows.find((row) => row.id === id && row.cutParentId);
    const hidden =
      cardForItem.has(id) || sowingCardForItem.has(id) ? hiddenRows.find((row) => row.id === id) : undefined;
    if (hidden) setInitialRows((current) => (current.some((row) => row.id === id) ? current : [...current, hidden]));
    setRows((current) =>
      hidden && !current.some((row) => row.id === id)
        ? [...current, { ...hidden, ...change }]
        : current.map((row) => {
            if (row.id === id) return { ...row, ...change };
            if (!cut || cut.cutParentId !== row.id || !row.greenManureDraft) return row;
            const updated = { ...cut, ...change };
            return {
              ...row,
              greenManureDraft: {
                profile: row.greenManureDraft.profile,
                cutDate: updated.plannedDate,
                nextCropDate: updated.greenManureCut?.nextCropDate,
                cutDetails: {
                  title: updated.title,
                  notes: updated.notes,
                  workRecap: updated.workRecap,
                  workItems: updated.workItems,
                },
              },
            };
          }),
    );
  }
  function revealActivity(id: string, date?: string) {
    if (cardForItem.has(id) && (visibleIds.has(id) || plan.relatedById.has(id))) {
      openPlannerActivity(id);
      return;
    }
    const hidden = allRows.find((row) => row.id === id && !visibleIds.has(id));
    const parent = hidden?.cutParentId ? hiddenRows.find((row) => row.id === hidden.cutParentId) : hidden;
    const fillDate = (row: PlannerRow) =>
      row.id === id && date && !row.plannedDate ? { ...row, plannedDate: date } : row;
    if (date) {
      setSaved(false);
      setActivityStatus('');
      setUnplannedTitle('');
    }
    if (parent) {
      focusAfterUpdate(id);
      setRows((current) =>
        current.some((row) => row.id === parent.id) ? current.map(fillDate) : [...current, fillDate(parent)],
      );
      setInitialRows((current) => (current.some((row) => row.id === parent.id) ? current : [...current, parent]));
    } else {
      if (date) setRows((current) => current.map(fillDate));
      openPlannerActivity(id);
    }
  }

  function stageRemoval(
    row: PlannerRow,
    { removeCrops = false, positionsOnly = false }: { removeCrops?: boolean; positionsOnly?: boolean } = {},
  ) {
    setSaved(false);
    setActivityStatus('');
    focusAfterUpdate(plan.removalReviewId);
    setStagedRemovals((current) => [...current, { row, removeCrops, positionsOnly }]);
    setRows((current) => current.filter((value) => value.id !== row.id));
    setError('');
  }

  function undoRemoval(id: string) {
    const removal = stagedRemovals.find((value) => value.row.id === id);
    if (!removal) return;
    const { row } = removal;
    focusAfterUpdate(row.id);
    setStagedRemovals((current) => current.filter((value) => value.row.id !== id));
    setRows((current) => [...current, row]);
    setError('');
  }

  return { overrideSowingCount, clearTransplantDay, addRow, changeRow, revealActivity, stageRemoval, undoRemoval };
}
