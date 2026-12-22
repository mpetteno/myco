/*
 * Changes to transplants already on the calendar: their positions, edited in the card and
 * saved together, and the sowing that grows their seedlings. The activity is loaded again first,
 * and an activity that changed elsewhere is refused.
 */

import type { PlannerRow } from '@/domain/activities/plannerRows';
import { loadOwnPlannedTransplant } from '@/features/planning/api/plannedActivityRepository';
import type { Plan } from '@/features/planning/types/planDraftTypes';
import type { TransplantDay } from '@/features/planning/types/transplantDays';
import { reviseTransplantBatch } from '@/features/records/api/activityRepository';

import type { Planner } from './plannerContext';
import type { CalendarRows } from './useCalendarRows';

export type ScheduledEdits = Pick<Planner, 'beginScheduledEdit' | 'saveScheduledEdit' | 'linkSowing'>;

// What changes the rows, for a sowing linked to a transplant that is not scheduled yet.
type RowChanges = Pick<Planner, 'changeRow' | 'showNewSowing'>;

/** Edits scheduled transplants. */
export function useScheduledEdits(plan: Plan, calendar: CalendarRows, rows: RowChanges): ScheduledEdits {
  const { source, garden, disabled, needsDraftSave } = plan;
  const owner = { gardenId: garden.id, draftId: source.draftId };

  async function beginScheduledEdit(id: string) {
    if (disabled || needsDraftSave) return;
    await plan.run(async () => {
      const activity = await loadOwnPlannedTransplant(id, owner);
      plan.openScheduledEdit(id, { activity, batch: activity.transplantBatch });
    });
  }

  async function saveScheduledEdit(id: string) {
    const edit = plan.scheduledEdits[id];
    if (!edit || disabled || needsDraftSave) return;
    const key = JSON.stringify(['revise-transplant-batch', id, edit.activity.version, edit.batch]);
    await plan.run(async () => {
      const saved = await plan.request(key, (id) =>
        reviseTransplantBatch(edit.activity, edit.batch, edit.activity.plannedDate, id),
      );
      plan.clearScheduledEdit(id);
      await calendar.adoptActivities([], [saved], { close: false });
    });
  }

  async function linkSowing(entry: TransplantDay, sowingId?: string, newSowing?: PlannerRow) {
    if (entry.status === 'draft') {
      rows.changeRow(entry.id, { transplantBatch: { ...entry.batch, sowingBatchId: sowingId } });
      if (newSowing) rows.showNewSowing(newSowing);
      return;
    }
    if (disabled || needsDraftSave) return;
    await plan.run(async () => {
      const activity = await loadOwnPlannedTransplant(entry.id, owner);
      const batch = { ...activity.transplantBatch, sowingBatchId: sowingId };
      // The key names the version read, so the request after a change elsewhere is a new one.
      const key = JSON.stringify(['link-sowing', activity.id, activity.version, batch]);
      const updated = await plan.request(key, (id) => reviseTransplantBatch(activity, batch, activity.plannedDate, id));
      await calendar.adoptActivities([], [updated], { close: false });
      if (newSowing) rows.showNewSowing(newSowing);
    });
  }

  return { beginScheduledEdit, saveScheduledEdit, linkSowing };
}
