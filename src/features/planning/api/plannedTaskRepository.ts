/*
 * The planned activity a plan draft acts on, read again before it is changed: it must still be
 * planned, in the same garden, from the same draft, or the plan refuses to go on.
 */

import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import type { TransplantBatch } from '@/domain/activities/transplantPositions';
import { loadActivity } from '@/features/records/api/activityRepository';
import { dataError } from '@/shared/errors/dataError';

type Owner = { gardenId: string; draftId: string | undefined };

/** A planned transplant, with the batch of positions it plants. */
export type PlannedTransplant = PlannedTask & { readonly transplantBatch: TransplantBatch };

/** Reads the planned activity `id` of the draft, refused as changed when it is no longer the draft's to plan. */
export async function loadOwnPlannedTask(id: string, owner: Owner): Promise<PlannedTask> {
  const task = await loadActivity(id);
  if (task.status !== 'planned' || task.gardenId !== owner.gardenId || task.sourceDraftId !== owner.draftId)
    throw dataError('timeline.plannedActivityChanged');
  return task;
}

/** As loadOwnPlannedTask, for a transplant whose positions are planned: refused as changed without them. */
export async function loadOwnPlannedTransplant(id: string, owner: Owner): Promise<PlannedTransplant> {
  const task = await loadOwnPlannedTask(id, owner);
  const batch = task.transplantBatch;
  if (!batch) throw dataError('timeline.plannedActivityChanged');
  return { ...task, transplantBatch: batch };
}
