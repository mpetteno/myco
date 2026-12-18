/*
 * What the garden workspace inspects for a calendar entry, an activity or a day, and again once
 * the work is read again: read from the backend, so a task completed elsewhere shows as recorded.
 */

import { latestRecorded } from '@/domain/activities/gardenTimeline';
import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import { isWorkOnlyCompletion } from '@/domain/activities/workModel';
import type { WorkEntry, WorkEvent } from '@/domain/activities/workModel';
import { isSeedbedOnlyActivity } from '@/domain/seedbed/recordedSeedbed';
import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import { loadActivity } from '@/features/records/api/activityRepository';
import { loadRecord } from '@/features/records/api/recordRepository';

/** What a calendar entry shows: its task as it is now, else the event it records. */
export async function readEntry(entry: WorkEntry): Promise<GardenInspection> {
  if (entry.task && (!entry.event || entry.task.areaId)) return readTask(entry.task);
  if (entry.event)
    return { kind: 'recorded', date: entry.date, event: await loadRecord(entry.gardenId, entry.event.id) };
  return { kind: 'empty', date: entry.date };
}

/** What a phone shows for an activity: a task always opens as the task. */
export function readPhoneActivity(entry: WorkEntry): Promise<GardenInspection> {
  return entry.task ? readTask(entry.task) : readEntry(entry);
}

/** The garden as recorded on a day: the latest layout recorded by then. */
export async function readDate(
  gardenId: string,
  date: string,
  events: readonly WorkEvent[],
): Promise<GardenInspection> {
  const latest = latestRecorded(events, date);
  return latest ? { kind: 'recorded', date, event: await loadRecord(gardenId, latest.id) } : { kind: 'empty', date };
}

/**
 * The read that shows `selected` again once the work is `events`: its record, while the work
 * still has it, or its task as it is now. Nothing for a day or a record gone: its day is read again.
 */
export function readAgain(
  gardenId: string,
  selected: GardenInspection,
  events: readonly WorkEvent[],
): (() => Promise<GardenInspection>) | undefined {
  if (selected.kind === 'recorded' && events.some((value) => value.id === selected.event.id && !value.deleted))
    return async () => ({ ...selected, event: await loadRecord(gardenId, selected.event.id) });
  if (selected.kind === 'planned' || selected.kind === 'seedbed') return () => readTask(selected.task);
  return undefined;
}

// A task as it is now: planned, or recorded by the event or the work that completed it.
async function readTask(task: PlannedTask): Promise<GardenInspection> {
  const latest = await loadActivity(task.id);
  if (latest.status === 'completed' && latest.completionEventId) {
    const event = await loadRecord(task.gardenId, latest.completionEventId);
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
