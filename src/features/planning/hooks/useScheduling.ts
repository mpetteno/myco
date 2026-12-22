/*
 * Puts rows of a plan draft on the calendar, and opens the record dialog for a row or for
 * an activity already scheduled. Nothing goes to the calendar while a request runs or the
 * draft has changes to save first. Rows are checked, and sent, in the order they happen.
 */

import { orderDraftActivities, orderSeedbedBeforeTransplants } from '@/domain/activities/draftActivityPlan';
import type { RelatedActivity } from '@/domain/activities/draftActivityPlan';
import { rowActivity } from '@/domain/activities/plannerRows';
import type { PlannerRow } from '@/domain/activities/plannerRows';
import { transplantBatchLines } from '@/domain/activities/transplantPositions';
import { loadOwnPlannedActivity } from '@/features/planning/api/plannedActivityRepository';
import type { Plan } from '@/features/planning/types/planDraftTypes';
import { scheduleDraftActivities } from '@/features/records/api/activityRepository';

import type { Planner } from './plannerContext';
import type { CalendarRows } from './useCalendarRows';

export type Scheduling = Pick<Planner, 'schedule' | 'recordRow' | 'recordScheduled'>;

/** Schedules rows, and starts recording one. */
export function useScheduling(plan: Plan, calendar: CalendarRows): Scheduling {
  const { source, review, garden, today, disabled, needsDraftSave } = plan;
  const { rowPayload, invalidActivity, reportRowProblem } = calendar;

  async function schedule(selected: readonly PlannerRow[], { close = false }: { close?: boolean } = {}) {
    if (disabled || needsDraftSave || !selected.length) return;
    const batchIds = new Set(selected.map((row) => row.id));
    for (const row of orderDraftActivities(selected, rowActivity)) {
      const problem = invalidActivity(row, batchIds);
      if (problem) {
        reportRowProblem(row, problem);
        return;
      }
    }
    const ordered = orderSeedbedBeforeTransplants(orderDraftActivities(selected, rowActivity), rowActivity);
    const payload = ordered.map((row) => rowPayload(row, batchIds));
    const key = JSON.stringify([
      'schedule',
      source.version,
      review.baseId,
      review.baseVersion,
      ordered.map((row) => row.id),
      payload,
    ]);
    await plan.run(async () => {
      const scheduled = await plan.request(key, (id) => scheduleDraftActivities({ source, review }, payload, id));
      await calendar.adoptActivities(ordered, scheduled, { close });
    });
  }

  function recordRow(row: PlannerRow) {
    if (disabled || needsDraftSave) return;
    const problem = invalidActivity({ ...row, plannedDate: today }, new Set(), { recordingDone: true });
    if (problem) {
      reportRowProblem(row, problem);
      return;
    }
    plan.clearFailure();
    const payload = rowPayload(row);
    plan.edit({
      type: 'recordingOpened',
      recording: {
        row,
        activity: {
          ...payload,
          seedbedLines: payload.transplantBatch
            ? transplantBatchLines(payload.seedbedLines, payload.transplantBatch)
            : payload.seedbedLines,
          plannedSnapshot: payload.transplantBatch ? garden : undefined,
          gardenId: garden.id,
          id: row.id,
          version: 0,
          order: 0,
          status: 'planned',
          draftActivity: true,
          greenManureCut: row.greenManureCut?.sowingId
            ? { ...row.greenManureCut, sowingId: row.greenManureCut.sowingId }
            : undefined,
          greenManureSownOn: plan.sowingDateForCut(row.greenManureCut?.sowingId),
        },
      },
    });
  }

  async function recordScheduled(scheduled: RelatedActivity) {
    if (disabled || needsDraftSave) return;
    await plan.run(async () => {
      const activity = await loadOwnPlannedActivity(scheduled.id, { gardenId: garden.id, draftId: source.draftId });
      plan.edit({ type: 'recordingOpened', recording: { activity: { ...activity, title: scheduled.title } } });
    });
  }

  return { schedule, recordRow, recordScheduled };
}
