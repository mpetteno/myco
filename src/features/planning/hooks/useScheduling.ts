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
import { dayKey } from '@/domain/records/gardenHistory';
import { loadPlannedTask, scheduleDraftActivities } from '@/features/actual-state/api/activityRepository';
import { timelineError } from '@/features/actual-state/api/timelineErrors';
import type { Plan } from '@/features/planning/types/planDraftTypes';
import { storageError, storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';

import type { Planner } from './plannerContext';
import type { CalendarRows } from './useCalendarRows';

export type Scheduling = Pick<Planner, 'schedule' | 'recordRow' | 'recordScheduled'>;

/** Schedules rows, and starts recording one. */
export function useScheduling(plan: Plan, calendar: CalendarRows): Scheduling {
  const { t } = useI18n();
  const { source, review, garden, today, isSaving, setSaving, disabled, needsDraftSave, setPending, setError } = plan;
  const { rowPayload, invalidActivity, reportRowProblem } = calendar;

  async function schedule(selected: readonly PlannerRow[], { close = false }: { close?: boolean } = {}) {
    if (isSaving() || disabled || needsDraftSave || !selected.length) return;
    const batchIds = new Set(selected.map((row) => row.id));
    for (const row of orderDraftActivities(selected, rowActivity)) {
      const problem = invalidActivity(row, batchIds);
      if (problem) {
        reportRowProblem(row, t(problem));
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
    setSaving(true);
    setPending(true);
    setError('');
    try {
      const scheduled = await plan.request(key, (id) =>
        scheduleDraftActivities({ source, today: dayKey(), review }, payload, id),
      );
      calendar.adoptTasks(ordered, scheduled, { close });
    } catch (problem) {
      setError(storageErrorText(timelineError(problem), t));
    } finally {
      setSaving(false);
      setPending(false);
    }
  }

  function recordRow(row: PlannerRow) {
    if (isSaving() || disabled || needsDraftSave) return;
    const problem = invalidActivity({ ...row, plannedDate: today }, new Set(), { record: true });
    if (problem) {
      reportRowProblem(row, t(problem));
      return;
    }
    setError('');
    const payload = rowPayload(row);
    plan.setRecording({
      row,
      task: {
        ...payload,
        seedbedPlan: payload.transplantBatch
          ? transplantBatchLines(payload.seedbedPlan, payload.transplantBatch)
          : payload.seedbedPlan,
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
    });
  }

  async function recordScheduled(scheduled: RelatedActivity) {
    if (isSaving() || disabled || needsDraftSave) return;
    setSaving(true);
    setPending(true);
    setError('');
    try {
      const task = await loadPlannedTask(scheduled.id);
      if (task.status !== 'planned' || task.gardenId !== garden.id || task.sourceDraftId !== source.draftId) {
        throw storageError('timeline.plannedActivityChanged');
      }
      plan.setRecording({ task: { ...task, title: scheduled.title, groundWork: scheduled.groundWork } });
    } catch (problem) {
      setError(storageErrorText(timelineError(problem), t));
    } finally {
      setSaving(false);
      setPending(false);
    }
  }

  return { schedule, recordRow, recordScheduled };
}
