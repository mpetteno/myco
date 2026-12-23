/*
 * Puts rows of a plan draft on the calendar, and opens the record dialog for a row or for
 * an activity already scheduled. Nothing goes to the calendar while a request runs or the
 * draft has changes to save first. Rows are checked, and sent, in the order they happen; the row
 * the server stops at is named and opened, as one refused here is opened.
 */

import { orderDraftActivities, orderSeedbedBeforeTransplants } from '@/domain/activities/activityProposals';
import type { RelatedActivity } from '@/domain/activities/activityProposals';
import { rowProposal } from '@/domain/activities/draftActivities';
import type { DraftActivity } from '@/domain/activities/draftActivities';
import { transplantBatchLines } from '@/domain/activities/transplantPositions';
import { loadOwnPlannedActivity } from '@/features/planning/api/plannedActivityRepository';
import type { DraftPlanState } from '@/features/planning/types/draftPlan';
import { refusedActivity } from '@/features/records/api/activityErrors';
import { scheduleDraftActivities } from '@/features/records/api/activityRepository';
import { dataError, toDataError } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { watchScreen } from '@/shared/ui/screenInFront';

import type { DraftPlanner } from './plannerContext';
import type { CalendarRows } from './useActivityAdoption';

export type Scheduling = Pick<DraftPlanner, 'schedule' | 'openRecordDialog' | 'openRecordDialogForActivity'>;

/** Schedules rows, and starts recording one. */
export function useScheduling(plan: DraftPlanState, calendar: CalendarRows): Scheduling {
  const { source, review, garden, today, disabled, needsDraftSave } = plan;
  const { rowPayload, rowProblemKey, reportRowProblem } = calendar;

  async function schedule(selected: readonly DraftActivity[], { close = false }: { close?: boolean } = {}) {
    if (disabled || needsDraftSave || !selected.length) return;
    const batchIds = new Set(selected.map((row) => row.id));
    for (const row of orderDraftActivities(selected, rowProposal)) {
      const problem = rowProblemKey(row, batchIds);
      if (problem) {
        reportRowProblem(row, dataError(problem));
        return;
      }
    }
    const ordered = orderSeedbedBeforeTransplants(orderDraftActivities(selected, rowProposal), rowProposal);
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
      try {
        const scheduled = await plan.request(key, (id) => scheduleDraftActivities({ source, review }, payload, id));
        await calendar.adoptActivities(ordered, scheduled, { close });
        return true;
      } catch (problem) {
        const failure = toDataError(problem);
        const row = ordered[refusedActivity(failure)];
        if (!row) throw failure;
        reportRowProblem(row, refusal(row, failure));
        return false;
      }
    });
  }

  function openRecordDialog(row: DraftActivity) {
    if (disabled || needsDraftSave) return;
    const problem = rowProblemKey({ ...row, plannedDate: today }, new Set(), { recordingDone: true });
    if (problem) {
      reportRowProblem(row, dataError(problem));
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

  async function openRecordDialogForActivity(scheduled: RelatedActivity) {
    if (disabled || needsDraftSave) return;
    plan.clearFailure();
    const inFront = watchScreen();
    // A read: it leaves nothing to save, so Back to draft asks nothing for it.
    await plan.read(async () => {
      const activity = await loadOwnPlannedActivity(scheduled.id, { gardenId: garden.id, draftId: source.draftId });
      if (!inFront()) return;
      plan.edit({ type: 'recordingOpened', recording: { activity: { ...activity, title: scheduled.title } } });
    });
  }

  return { schedule, openRecordDialog, openRecordDialogForActivity };
}

// Why the server refused one of the rows sent, with the row's name before it.
function refusal(row: DraftActivity, { kind, messageKey = 'error.unknown', values }: DataError): DataError {
  const problem = { key: messageKey, values };
  return dataError('planning.activityRefused', { kind, values: { activity: row.title, problem } });
}
