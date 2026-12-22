/*
 * What the garden workspace inspects for a calendar entry, an activity or a day, and again once
 * the work is read again: read from the backend, so a task completed elsewhere shows as recorded.
 */

import { latestRecorded } from '@/domain/activities/gardenTimeline';
import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import { isWorkOnlyCompletion } from '@/domain/activities/workModel';
import type { WorkEntry, WorkEvent } from '@/domain/activities/workModel';
import { isSeedbedOnlyActivity } from '@/domain/seedbed/recordedSeedbed';
import { sceneKey } from '@/features/actual-state/utils/gardenInspection';
import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import { loadActivity } from '@/features/records/api/activityRepository';
import { loadRecord } from '@/features/records/api/recordRepository';

type RecordedInspection = Extract<GardenInspection, { kind: 'recorded' }>;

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
  if (!latest) return { kind: 'empty', date };
  return { kind: 'recorded', date, event: await loadRecord(gardenId, latest.id), latestOfDay: true };
}

/**
 * The read that shows `selected` again once the work is `events`: a record read as its day shows
 * the day's latest one now; a record opened another way, while the work still has it, or a task,
 * is read again as itself. Nothing for a day or a record gone: its day is read again. A record
 * that took the place of an older one keeps that scene while its version is the same; a newer
 * record of the day keeps the scene of the one it replaces.
 */
export function readAgain(
  gardenId: string,
  selected: GardenInspection,
  events: readonly WorkEvent[],
): (() => Promise<GardenInspection>) | undefined {
  if (selected.kind === 'recorded' && selected.latestOfDay)
    return async () => {
      const next = await readDate(gardenId, selected.date, events);
      if (next.kind !== 'recorded') return next;
      return next.event.id === selected.event.id ? keptScene(selected, next) : { ...next, follows: sceneKey(selected) };
    };
  if (selected.kind === 'recorded' && events.some((value) => value.id === selected.event.id && !value.deleted))
    return async () => keptScene(selected, { ...selected, event: await loadRecord(gardenId, selected.event.id) });
  if (selected.kind === 'planned' || selected.kind === 'seedbed' || selected.kind === 'work')
    return () => readTask(selected.task);
  return undefined;
}

/**
 * The read that makes `selected` follow the work `after`, which the store read on its own: a
 * record read as its day shows the day's latest one now, and keeps its scene; anything else is
 * read as a refresh reads it again (`readAgain`), or as its day.
 */
export function readFollowing(
  gardenId: string,
  selected: GardenInspection,
  after: readonly WorkEvent[],
): () => Promise<GardenInspection> {
  const day = () => readDate(gardenId, selected.date, after);
  if (selected.kind === 'recorded' && selected.latestOfDay)
    return async () => {
      const next = await day();
      return next.kind === 'recorded' ? { ...next, follows: sceneKey(selected) } : next;
    };
  return readAgain(gardenId, selected, after) ?? day;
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

// A record read again: the scene it took the place of stays while its version is the same.
function keptScene(selected: RecordedInspection, next: RecordedInspection): RecordedInspection {
  const { follows, ...shown } = next;
  return selected.follows && next.event.eventVersion === selected.event.eventVersion
    ? { ...shown, follows: selected.follows }
    : shown;
}
