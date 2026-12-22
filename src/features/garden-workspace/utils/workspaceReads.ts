/*
 * What the garden workspace inspects for a calendar entry, an activity or a day, and again once
 * the work is read again: read from the backend, so an activity completed elsewhere shows as recorded.
 */

import { isWorkOnlyCompletion } from '@/domain/activities/activities';
import type { Activity } from '@/domain/activities/activities';
import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import type { ListedRecord } from '@/domain/records/records';
import { latestRecorded } from '@/domain/records/records';
import { isSeedbedOnlyActivity } from '@/domain/seedbed/recordedSeedbed';
import { sceneKey } from '@/features/actual-state/utils/gardenInspection';
import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import { loadActivity } from '@/features/records/api/activityRepository';
import { loadRecord } from '@/features/records/api/recordRepository';

type RecordedInspection = Extract<GardenInspection, { kind: 'recorded' }>;

/** What a calendar entry shows: its activity as it is now, else its record. */
export async function readEntry(entry: CalendarEntry): Promise<GardenInspection> {
  if (entry.activity && (!entry.record || entry.activity.areaId)) return readActivity(entry.activity);
  if (entry.record)
    return { kind: 'recorded', date: entry.date, record: await loadRecord(entry.gardenId, entry.record.id) };
  return { kind: 'empty', date: entry.date };
}

/** What a phone shows for an activity: an activity always opens as the activity. */
export function readPhoneActivity(entry: CalendarEntry): Promise<GardenInspection> {
  return entry.activity ? readActivity(entry.activity) : readEntry(entry);
}

/** The garden as recorded on a day: the latest layout recorded by then. */
export async function readDate(
  gardenId: string,
  date: string,
  records: readonly ListedRecord[],
): Promise<GardenInspection> {
  const latest = latestRecorded(records, date);
  if (!latest) return { kind: 'empty', date };
  return { kind: 'recorded', date, record: await loadRecord(gardenId, latest.id), latestOfDay: true };
}

/**
 * The read that shows `selected` again once the records are `records`: a record read as its day shows
 * the day's latest one now; a record opened another way, while the work still has it, or an activity,
 * is read again as itself. Nothing for a day or a record gone: its day is read again. A record
 * that took the place of an older one keeps that scene while its version is the same; a newer
 * record of the day keeps the scene of the one it replaces.
 */
export function readAgain(
  gardenId: string,
  selected: GardenInspection,
  records: readonly ListedRecord[],
): (() => Promise<GardenInspection>) | undefined {
  if (selected.kind === 'recorded' && selected.latestOfDay)
    return async () => {
      const next = await readDate(gardenId, selected.date, records);
      if (next.kind !== 'recorded') return next;
      return next.record.id === selected.record.id
        ? keptScene(selected, next)
        : { ...next, follows: sceneKey(selected) };
    };
  if (selected.kind === 'recorded' && records.some((value) => value.id === selected.record.id && !value.deleted))
    return async () => keptScene(selected, { ...selected, record: await loadRecord(gardenId, selected.record.id) });
  if (selected.kind === 'planned' || selected.kind === 'seedbed' || selected.kind === 'work')
    return () => readActivity(selected.activity);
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
  after: readonly ListedRecord[],
): () => Promise<GardenInspection> {
  const day = () => readDate(gardenId, selected.date, after);
  if (selected.kind === 'recorded' && selected.latestOfDay)
    return async () => {
      const next = await day();
      return next.kind === 'recorded' ? { ...next, follows: sceneKey(selected) } : next;
    };
  return readAgain(gardenId, selected, after) ?? day;
}

// An activity as it is now: planned, or recorded by the record or the work that completed it.
async function readActivity(activity: Activity): Promise<GardenInspection> {
  const latest = await loadActivity(activity.id);
  if (latest.status === 'completed' && latest.completionRecordId) {
    const record = await loadRecord(activity.gardenId, latest.completionRecordId);
    return { kind: 'recorded', date: record.date, record, activity: latest };
  }
  if (latest.status === 'completed' && isSeedbedOnlyActivity(latest.activityType)) {
    return { kind: 'seedbed', date: latest.completedDate ?? latest.plannedDate, activity: latest };
  }
  if (latest.status === 'completed' && isWorkOnlyCompletion(latest)) {
    return { kind: 'work', date: latest.completedDate ?? latest.plannedDate, activity: latest };
  }
  return { kind: 'planned', date: latest.plannedDate, activity: latest };
}

// A record read again: the scene it took the place of stays while its version is the same.
function keptScene(selected: RecordedInspection, next: RecordedInspection): RecordedInspection {
  const { follows, ...shown } = next;
  return selected.follows && next.record.version === selected.record.version
    ? { ...shown, follows: selected.follows }
    : shown;
}
