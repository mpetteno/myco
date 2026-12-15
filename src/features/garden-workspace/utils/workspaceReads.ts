/*
 * What the garden workspace inspects for a calendar entry, a task or a day, read again from
 * the backend so a task completed elsewhere shows as recorded. Also the screen and the bed
 * an inspection opens on.
 */

import { latestRecorded } from '@/domain/activities/gardenTimeline';
import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import { isWorkOnlyCompletion } from '@/domain/activities/workModel';
import type { WorkEntry, WorkEvent } from '@/domain/activities/workModel';
import { isSeedbedOnlyActivity } from '@/domain/seedbed/recordedSeedbed';
import { loadPlannedTask } from '@/features/actual-state/api/activityRepository';
import { loadGardenEvent } from '@/features/actual-state/api/historyRepository';
import { inspectionDocument } from '@/features/actual-state/utils/gardenInspection';
import type { BedFocus, GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import type { GardenWorkspaceView } from '@/features/gardens/utils/workspaceSession';

/** What a calendar entry shows: its task as it is now, else the event it records. */
export async function readEntry(entry: WorkEntry): Promise<GardenInspection> {
  if (entry.task && (!entry.event || entry.task.areaId)) return readTask(entry.task);
  if (entry.event)
    return { kind: 'recorded', date: entry.date, event: await loadGardenEvent(entry.gardenId, entry.event.id) };
  return { kind: 'empty', date: entry.date };
}

/** What a phone shows for an activity: a task always opens as the task. */
export function readPhoneActivity(entry: WorkEntry): Promise<GardenInspection> {
  return entry.task ? readTask(entry.task) : readEntry(entry);
}

/** A task as it is now: planned, or recorded by the event or the work that completed it. */
export async function readTask(task: PlannedTask): Promise<GardenInspection> {
  const latest = await loadPlannedTask(task.id);
  if (latest.status === 'completed' && latest.completionEventId) {
    const event = await loadGardenEvent(task.gardenId, latest.completionEventId);
    return { kind: 'recorded', date: event.date, event, task: latest };
  }
  if (latest.status === 'completed' && isSeedbedOnlyActivity(latest.activityType)) {
    return { kind: 'seedbed', date: latest.completedDate ?? latest.plannedDate, task: latest };
  }
  if (latest.status === 'completed' && isWorkOnlyCompletion(latest)) {
    return { kind: 'work', date: latest.completedDate ?? latest.plannedDate, task: latest };
  }
  return { kind: 'planned', date: latest.plannedDate, task: latest };
}

/** The garden as recorded on a day: the latest layout recorded by then. */
export async function readDate(
  gardenId: string,
  date: string,
  events: readonly WorkEvent[],
): Promise<GardenInspection> {
  const latest = latestRecorded(events, date);
  return latest
    ? { kind: 'recorded', date, event: await loadGardenEvent(gardenId, latest.id) }
    : { kind: 'empty', date };
}

/** The screen an inspection opens on: the seedbed for seedbed work, else the layout. */
export function viewForInspection(inspection: GardenInspection): GardenWorkspaceView {
  return inspection.kind === 'seedbed' ||
    (inspection.kind === 'planned' && isSeedbedOnlyActivity(inspection.task.activityType))
    ? 'seedbed'
    : 'layout';
}

/** The bed an inspection is about, when it is about one area or one plant outcome. */
export function areaActivityBed(inspection: GardenInspection): BedFocus | undefined {
  const bedId = inspectedBedId(inspection);
  return bedId ? inspectionDocument(inspection)?.beds.find((bed) => bed.id === bedId) : undefined;
}

// A plant outcome names its bed; otherwise a task about one area does.
function inspectedBedId(inspection: GardenInspection): string | undefined {
  if (inspection.kind === 'recorded' && inspection.event.plantOutcome) return inspection.event.bedId;
  const task = inspection.kind === 'planned' || inspection.kind === 'recorded' ? inspection.task : undefined;
  return task?.areaId ? task.bedId : undefined;
}
