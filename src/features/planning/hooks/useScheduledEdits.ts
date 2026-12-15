/*
 * Changes to transplants already on the calendar: their positions, edited in the card and
 * saved together, and the sowing that grows their seedlings. The task is loaded again first,
 * and a task that changed elsewhere is refused.
 */

import type { PlannerRow } from '@/domain/activities/plannerRows';
import { homeGrownCount } from '@/domain/activities/transplantPositions';
import { loadPlannedTask, reviseTransplantBatch } from '@/features/actual-state/api/activityRepository';
import { timelineError } from '@/features/actual-state/api/timelineErrors';
import type { Plan } from '@/features/planning/types/planDraftTypes';
import type { TransplantDay } from '@/features/planning/types/transplantDays';
import { storageError, storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';

import type { Planner } from './plannerContext';
import type { CalendarRows } from './useCalendarRows';

export type ScheduledEdits = Pick<
  Planner,
  'beginScheduledEdit' | 'clearScheduledEdit' | 'saveScheduledEdit' | 'linkSowing'
>;

// What changes the rows, for a sowing linked to a transplant that is not scheduled yet.
type RowChanges = Pick<Planner, 'changeRow' | 'showNewSowing'>;

/** Edits scheduled transplants. */
export function useScheduledEdits(plan: Plan, calendar: CalendarRows, rows: RowChanges): ScheduledEdits {
  const { t } = useI18n();
  const { source, garden, isSaving, setSaving, disabled, needsDraftSave, setPending, setError, setScheduledEdits } =
    plan;

  function clearScheduledEdit(id: string) {
    setScheduledEdits((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  async function beginScheduledEdit(id: string) {
    if (isSaving() || disabled || needsDraftSave) return;
    setSaving(true);
    setPending(true);
    setError('');
    try {
      const task = await loadPlannedTask(id);
      if (
        task.status !== 'planned' ||
        task.gardenId !== garden.id ||
        task.sourceDraftId !== source.draftId ||
        !task.transplantBatch
      ) {
        throw storageError('timeline.plannedActivityChanged');
      }
      const batch = { ...task.transplantBatch, seedbedCount: homeGrownCount(task.transplantBatch) };
      setScheduledEdits((current) => ({ ...current, [id]: { task, batch } }));
    } catch (problem) {
      setError(storageErrorText(timelineError(problem), t));
    } finally {
      setSaving(false);
      setPending(false);
    }
  }

  async function saveScheduledEdit(id: string) {
    const edit = plan.scheduledEdits[id];
    if (!edit || isSaving() || disabled || needsDraftSave) return;
    setSaving(true);
    setPending(true);
    setError('');
    try {
      const key = JSON.stringify(['revise-transplant-batch', id, edit.task.version, edit.batch]);
      const saved = await plan.request(key, (id) =>
        reviseTransplantBatch(edit.task, edit.batch, edit.task.plannedDate, id),
      );
      clearScheduledEdit(id);
      calendar.adoptTasks([], [saved], { close: false });
    } catch (problem) {
      setError(storageErrorText(timelineError(problem), t));
    } finally {
      setSaving(false);
      setPending(false);
    }
  }

  async function linkSowing(entry: TransplantDay, sowingId?: string, newSowing?: PlannerRow) {
    if (entry.status === 'draft') {
      rows.changeRow(entry.id, { transplantBatch: { ...entry.batch, sowingBatchId: sowingId } });
      if (newSowing) rows.showNewSowing(newSowing);
      return;
    }
    if (isSaving() || disabled || needsDraftSave) return;
    setSaving(true);
    setPending(true);
    setError('');
    try {
      const task = await loadPlannedTask(entry.id);
      if (
        task.status !== 'planned' ||
        task.gardenId !== garden.id ||
        task.sourceDraftId !== source.draftId ||
        !task.transplantBatch
      ) {
        throw storageError('timeline.plannedActivityChanged');
      }
      const batch = {
        ...task.transplantBatch,
        seedbedCount: homeGrownCount(task.transplantBatch),
        sowingBatchId: sowingId,
      };
      const key = JSON.stringify(['link-sowing', task.id, task.version, batch]);
      const updated = await plan.request(key, (id) => reviseTransplantBatch(task, batch, task.plannedDate, id));
      calendar.adoptTasks([], [updated], { close: false });
      if (newSowing) rows.showNewSowing(newSowing);
    } catch (problem) {
      setError(storageErrorText(timelineError(problem), t));
    } finally {
      setSaving(false);
      setPending(false);
    }
  }

  return { beginScheduledEdit, clearScheduledEdit, saveScheduledEdit, linkSowing };
}
