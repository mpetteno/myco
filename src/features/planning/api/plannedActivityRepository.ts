/*
 * The activity a plan draft acts on, read again before it is changed: it must still be planned, or
 * completed when it is to be undone, in the same garden, from the same draft, or the plan refuses to go on.
 */

import type { Activity, ActivityStatus } from '@/domain/activities/activities';
import type { TransplantBatch } from '@/domain/activities/transplantPositions';
import { loadActivity } from '@/features/records/api/activityRepository';
import { dataError } from '@/shared/errors/dataError';

type Owner = { gardenId: string; draftId: string | undefined };

/** A planned transplant, with the batch of positions it plants. */
export type PlannedTransplant = Activity & { readonly transplantBatch: TransplantBatch };

/** Reads the planned activity `id` of the draft, refused as changed when it is no longer the draft's to plan. */
export async function loadOwnPlannedActivity(id: string, owner: Owner): Promise<Activity> {
  return loadOwnActivity(id, owner, 'planned');
}

/** As loadOwnPlannedActivity, for an activity done from the draft. */
export async function loadOwnCompletedActivity(id: string, owner: Owner): Promise<Activity> {
  return loadOwnActivity(id, owner, 'completed');
}

/** As loadOwnPlannedActivity, for a transplant whose positions are planned: refused as changed without them. */
export async function loadOwnPlannedTransplant(id: string, owner: Owner): Promise<PlannedTransplant> {
  const activity = await loadOwnPlannedActivity(id, owner);
  const batch = activity.transplantBatch;
  if (!batch) throw changed();
  return { ...activity, transplantBatch: batch };
}

async function loadOwnActivity(id: string, owner: Owner, status: ActivityStatus): Promise<Activity> {
  const activity = await loadActivity(id);
  if (activity.status !== status || activity.gardenId !== owner.gardenId || activity.sourceDraftId !== owner.draftId)
    throw changed();
  return activity;
}

// Someone finished, moved or took back the activity: the plan has to be read again.
const changed = () => dataError('planning.plannedActivityChanged', { kind: 'conflict' });
