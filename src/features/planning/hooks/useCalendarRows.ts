/*
 * How a row of a plan draft goes to the calendar and comes back from it: the activity a row
 * sends, the problem that stops it, and what the plan keeps once the calendar holds a task.
 * A scheduled row leaves the plan; a green manure cut planned with its sowing stays, now
 * linked to the scheduled sowing.
 */

import { activitySuggestions } from '@/domain/activities/activitySuggestions';
import { activityKey } from '@/domain/activities/draftActivityPlan';
import type { ScheduleRow } from '@/domain/activities/draftActivityPlan';
import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import { rowProblem, scheduleRowOf } from '@/domain/activities/planChecks';
import {
  draftRowKey,
  relatedActivity,
  reservationForTask,
  savedRow,
  isPositionSuggestion,
} from '@/domain/activities/plannerRows';
import type { PlannerRow } from '@/domain/activities/plannerRows';
import type { Plan, ReviewContext } from '@/features/planning/types/planDraftTypes';
import { dataError } from '@/shared/errors/dataError';
import type { TranslationKey } from '@/shared/i18n/i18n';

export type CalendarRows = {
  rowPayload: (row: PlannerRow, batchIds?: ReadonlySet<string>) => ScheduleRow;
  /** The translation key of what stops the row from being scheduled, or recorded with `record`. */
  invalidActivity: (
    row: PlannerRow,
    batchIds: ReadonlySet<string>,
    options?: { record?: boolean },
  ) => TranslationKey | undefined;
  /** Marks the row, says why it stopped the plan, and opens the row on its first invalid field. */
  reportRowProblem: (row: PlannerRow, problem: TranslationKey) => void;
  /** Takes the tasks the calendar saved for `selected` into the review, drops their rows, and returns the new context. */
  adoptTasks: (
    selected: readonly PlannerRow[],
    tasks: readonly PlannedTask[],
    options: { close: boolean },
  ) => Promise<ReviewContext>;
};

/** Checks and sends rows to the calendar, and adopts what it saved. */
export function useCalendarRows(plan: Plan): CalendarRows {
  const { source, garden, initialRows, editableRows, positionPlans, edit, fail, focusAfterUpdate } = plan;

  function rowPayload(row: PlannerRow, batchIds?: ReadonlySet<string>) {
    return scheduleRowOf(row, positionPlans.get(row.id), batchIds);
  }

  function invalidActivity(
    row: PlannerRow,
    batchIds: ReadonlySet<string>,
    { record = false }: { record?: boolean } = {},
  ) {
    return rowProblem(row, {
      gardenId: garden.id,
      referencesLoaded: plan.reference.loaded,
      positionPlan: positionPlans.get(row.id),
      batchIds,
      relatedById: plan.relatedById,
      sowingDate: plan.sowingDateForCut,
      record,
    });
  }

  function reportRowProblem(row: PlannerRow, problem: TranslationKey) {
    edit({ type: 'rowRefused', id: row.id });
    fail(dataError(problem));
    const invalid = document.getElementById(row.id)?.querySelector(':invalid');
    const details = invalid?.closest('details');
    if (details) details.open = true;
    plan.openPlannerActivity(row.id);
  }

  async function adoptTasks(
    selected: readonly PlannerRow[],
    tasks: readonly PlannedTask[],
    { close }: { close: boolean },
  ): Promise<ReviewContext> {
    const { next, committed, promotedCuts, replaced } = adoption(plan, selected, tasks);
    const remaining = [...editableRows.filter((row) => !committed.has(row.id)), ...promotedCuts];
    const extraPositions = plan.missingPositionRows(remaining, next);
    const baseline = [...initialRows.filter((row) => !committed.has(row.id)), ...promotedCuts, ...extraPositions];
    const kept = plan.stored.rows.filter((row) => !replaced.has(draftRowKey(row)));
    let failure: unknown;
    // The saved list changes only when a scheduled row or a promoted cut is in it.
    if (kept.length < plan.stored.rows.length || promotedCuts.length)
      await plan.storeRows(source, [...kept, ...promotedCuts.map(savedRow)]).catch((problem: unknown) => {
        failure = problem;
      });
    const stored = failure === undefined;
    const [task] = tasks;
    const told = !close && tasks.length === 1;
    edit({
      type: 'tasksAdopted',
      context: next,
      rows: [...remaining, ...extraPositions],
      // A cut whose rows could not be saved is not saved, so it does not count as such.
      baseline: stored ? baseline : baseline.filter((row) => !promotedCuts.some((cut) => cut.id === row.id)),
      notice: told
        ? {
            key: task.status === 'completed' ? 'timeline.activityRecorded' : 'timeline.activityScheduleSaved',
            activity: task.title,
          }
        : undefined,
    });
    if (told) focusAfterUpdate(task.id);
    if (!stored) fail(failure);
    plan.onSaved(tasks, close && stored);
    return next;
  }

  return { rowPayload, invalidActivity, reportRowProblem, adoptTasks };
}

// What the calendar's tasks change in the plan: the review holds them, their rows leave, and a
// green manure cut planned with a scheduled sowing now points at the sowing's task.
function adoption(plan: Plan, selected: readonly PlannerRow[], tasks: readonly PlannedTask[]) {
  const { review, context, garden, visibleRows } = plan;
  const committed = new Map(selected.map((row, index) => [row.id, tasks[index]]));
  const updated = tasks.map(relatedActivity);
  const updatedIds = new Set(updated.map((task) => task.id));
  const nextReview = {
    ...review,
    related: [...review.related.filter((row) => !updatedIds.has(row.id)), ...updated],
    transplantReservations: [
      ...review.transplantReservations.filter((row) => !updatedIds.has(row.id)),
      ...tasks
        .filter((task) => task.activityType === 'transplant' && task.status === 'planned')
        .map(reservationForTask),
    ],
  };
  const promotedCuts = visibleRows.flatMap((row) => {
    const parent = row.cutParentId ? committed.get(row.cutParentId) : undefined;
    if (!parent || !row.greenManureCut || committed.has(row.id)) return [];
    return [{ ...row, cutParentId: undefined, greenManureCut: { ...row.greenManureCut, sowingId: parent.id } }];
  });
  const replaced = new Set(selected.map((row) => draftRowKey(savedRow(row))));
  const next: ReviewContext = {
    ...context,
    review: nextReview,
    proposals: activitySuggestions(garden, nextReview).filter(
      (proposal) => isPositionSuggestion(proposal) || !replaced.has(`activity:${activityKey(proposal)}`),
    ),
  };
  return { next, committed, promotedCuts, replaced };
}
