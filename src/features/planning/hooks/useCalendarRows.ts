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
import { readDraftPlan, writeDraftPlan } from '@/features/planning/utils/draftPlanStorage';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';

export type CalendarRows = {
  rowPayload: (row: PlannerRow, batchIds?: ReadonlySet<string>) => ScheduleRow;
  /** The translation key of what stops the row from being scheduled, or recorded with `record`. */
  invalidActivity: (
    row: PlannerRow,
    batchIds: ReadonlySet<string>,
    options?: { record?: boolean },
  ) => TranslationKey | undefined;
  /** Marks the row, shows the message and opens the row on its first invalid field. */
  reportRowProblem: (row: PlannerRow, message: string) => void;
  /** Takes the tasks the calendar saved for `selected` into the review, drops their rows, and returns the new context. */
  adoptTasks: (
    selected: readonly PlannerRow[],
    tasks: readonly PlannedTask[],
    options: { close: boolean },
  ) => ReviewContext;
};

/** Checks and sends rows to the calendar, and adopts what it saved. */
export function useCalendarRows(plan: Plan): CalendarRows {
  const { t } = useI18n();
  const { userId, source, review, context, garden, initialRows, editableRows, visibleRows, positionPlans } = plan;
  const { setRows, setInitialRows, setError, setActivityStatus, focusAfterUpdate } = plan;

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

  function reportRowProblem(row: PlannerRow, message: string) {
    plan.setInvalidRows(new Set([row.id]));
    setError(message);
    const invalid = document.getElementById(row.id)?.querySelector(':invalid');
    const details = invalid?.closest('details');
    if (details) details.open = true;
    plan.openPlannerActivity(row.id);
  }

  function adoptTasks(
    selected: readonly PlannerRow[],
    tasks: readonly PlannedTask[],
    { close }: { close: boolean },
  ): ReviewContext {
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
    const next = {
      ...context,
      review: nextReview,
      proposals: activitySuggestions(garden, nextReview).filter(
        (proposal) => isPositionSuggestion(proposal) || !replaced.has(`activity:${activityKey(proposal)}`),
      ),
    };
    const remaining = [...editableRows.filter((row) => !committed.has(row.id)), ...promotedCuts];
    const extraPositions = plan.missingPositionRows(remaining, next);
    const remainingBaseline = [
      ...initialRows.filter((row) => !committed.has(row.id)),
      ...promotedCuts,
      ...extraPositions,
    ];
    setRows([...remaining, ...extraPositions]);
    plan.setSeedbedChanges(new Map());
    setInitialRows(remainingBaseline);
    plan.setContext(next);
    plan.setSowingSelections((current) =>
      Object.fromEntries(
        Object.entries(current).map(([id, selections]) => [
          committed.get(id)?.id ?? id,
          Object.fromEntries(
            Object.entries(selections).map(([key, sowing]) => [key, committed.get(sowing)?.id ?? sowing]),
          ),
        ]),
      ),
    );
    plan.setInvalidRows(new Set());
    plan.setSaved(false);
    plan.setUnplannedTitle('');
    if (!close && tasks.length === 1) {
      focusAfterUpdate(tasks[0].id);
      setActivityStatus(
        t(tasks[0].status === 'completed' ? 'timeline.activityRecorded' : 'timeline.activityScheduleSaved', {
          activity: tasks[0].title,
        }),
      );
    }
    let stored = true;
    try {
      const cached = readDraftPlan(userId, source).filter((row) => !replaced.has(draftRowKey(row)));
      writeDraftPlan(userId, source, [...cached, ...promotedCuts.map(savedRow)]);
    } catch {
      stored = false;
      setError(t('timeline.draftPlanStorageFailed'));
      if (promotedCuts.length)
        setInitialRows(remainingBaseline.filter((row) => !promotedCuts.some((cut) => cut.id === row.id)));
    }
    plan.onSaved(tasks, close && stored);
    return next;
  }

  return { rowPayload, invalidActivity, reportRowProblem, adoptTasks };
}
