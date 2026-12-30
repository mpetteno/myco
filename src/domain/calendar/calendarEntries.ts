/*
 * The one list the calendars show, which joins activities with records: an activity and the
 * record that completed it make one entry. Overdue is never stored: it is a planned activity
 * whose day has passed. See docs/activities.md.
 */

import { isWorkOnlyCompletion } from '@/domain/activities/activities';
import type { ActivityType, ListedActivity } from '@/domain/activities/activities';
import { withAreaNumbers } from '@/domain/activities/areaMark';
import { isHarvest } from '@/domain/records/plantOutcomes';
import type { ListedRecord } from '@/domain/records/records';
import { isSeedbedOnlyActivity } from '@/domain/seedbed/recordedSeedbed';
import type { TranslationKey } from '@/shared/i18n/i18n';

import { gardenBedKey } from './gardenBedKey';

/** The statuses a calendar subscription can include. */
export const calendarStatuses = ['planned', 'completed'] as const;

export type CalendarStatus = (typeof calendarStatuses)[number];

export const workStatuses = ['planned', 'overdue', 'completed', 'cancelled'] as const;

export type WorkStatus = (typeof workStatuses)[number];

/** The message that names each status. */
export const workStatusLabels = {
  planned: 'activity.status.planned',
  overdue: 'activity.status.overdue',
  completed: 'activity.status.completed',
  cancelled: 'activity.status.cancelled',
} as const satisfies Record<WorkStatus, TranslationKey>;

export type CalendarEntry = {
  readonly id: string;
  readonly gardenId: string;
  readonly bedId?: string;
  readonly bedName?: string;
  /** The title as it is shown: that of the record or of the activity, with the numbers of its areas. */
  readonly title: string;
  readonly notes: string;
  readonly date: string;
  readonly status: WorkStatus;
  readonly activityType: ActivityType;
  readonly activity?: ListedActivity;
  readonly record?: ListedRecord;
  readonly historyRemoved?: boolean;
  readonly plannedDate?: string;
};

export type WorkFilters = {
  readonly gardenIds: readonly string[];
  readonly bed: string;
  /** One status, or '' for the active ones. */
  readonly status: WorkStatus | '';
  /** One activity, or '' for every activity. */
  readonly activity: ActivityType | '';
  readonly month: string;
  readonly day: string;
  readonly allDates: boolean;
};

/**
 * Activities and records in one list by date: a completed activity shows what its record says.
 * `today` is the person's day, which tells planned work from work left undone.
 */
export function combineWork(
  activities: readonly ListedActivity[],
  records: readonly ListedRecord[],
  today: string,
): CalendarEntry[] {
  const byId = new Map(records.map((record) => [record.id, record]));
  const linked = new Set(activities.map((activity) => activity.completionRecordId).filter(Boolean));
  const result: CalendarEntry[] = activities.map((activity) => activityEntry(activity, byId, today));
  for (const record of records) if (!record.deleted && !linked.has(record.id)) result.push(recordEntry(record));
  return result.sort((a, b) => a.date.localeCompare(b.date) || comparePlaceInDay(a, b) || a.id.localeCompare(b.id));
}

/** Whether the work is planned for today or an earlier day, so it may have been done. */
export const isDueWork = (entry: CalendarEntry, today: string): boolean =>
  entry.activity?.status === 'planned' && entry.date <= today;

/** With no status chosen, cancelled work is left out. */
export function filterWork(entries: readonly CalendarEntry[], filters: WorkFilters): CalendarEntry[] {
  return entries.filter(
    (entry) =>
      filters.gardenIds.includes(entry.gardenId) &&
      (!filters.bed || (entry.bedId !== undefined && gardenBedKey(entry.gardenId, entry.bedId) === filters.bed)) &&
      (!filters.status ? entry.status !== 'cancelled' : entry.status === filters.status) &&
      (!filters.activity || entry.activityType === filters.activity) &&
      (!filters.day || entry.date === filters.day) &&
      (filters.allDates || entry.date.startsWith(filters.month)),
  );
}

// Records first, in the order recorded, then the work that has none, in the order scheduled: the
// database numbers the two apart, so a record's number says nothing beside an activity's.
function comparePlaceInDay(a: CalendarEntry, b: CalendarEntry): number {
  if (a.record && b.record) return a.record.order - b.record.order;
  if (a.record || b.record) return a.record ? -1 : 1;
  return (a.activity?.order ?? 0) - (b.activity?.order ?? 0);
}

// An activity as an entry; once completed, it shows what its record says.
function activityEntry(
  activity: ListedActivity,
  byId: ReadonlyMap<string, ListedRecord>,
  today: string,
): CalendarEntry {
  const record = activity.completionRecordId ? byId.get(activity.completionRecordId) : undefined;
  const completed = activity.status === 'completed';
  return {
    id: `work:${activity.id}`,
    gardenId: activity.gardenId,
    bedId: activity.bedId || undefined,
    bedName: record?.bedName ?? activity.bedName,
    title: withAreaNumbers(record?.title ?? activity.title, record ? record.areaNumbers : activity.areaNumbers),
    notes: record?.notes ?? (completed ? (activity.completedNotes ?? '') : activity.notes),
    date: completed ? (record?.date ?? activity.completedDate ?? activity.plannedDate) : activity.plannedDate,
    status: activity.status === 'planned' && activity.plannedDate < today ? 'overdue' : activity.status,
    activityType: activity.activityType,
    activity,
    record: record?.deleted ? undefined : record,
    historyRemoved:
      completed &&
      !isSeedbedOnlyActivity(activity.activityType) &&
      !isWorkOnlyCompletion(activity) &&
      (!record || record.deleted),
    plannedDate:
      activity.activityType === 'seedbed_loss' || activity.activityType === 'seedbed_discard'
        ? undefined
        : activity.plannedDate,
  };
}

// A record no activity stands for.
function recordEntry(record: ListedRecord): CalendarEntry {
  return {
    id: `record:${record.id}`,
    gardenId: record.gardenId,
    bedId: record.bedId,
    bedName: record.bedName,
    title: withAreaNumbers(record.title, record.areaNumbers),
    notes: record.notes,
    date: record.plantOutcome?.occurredOn ?? record.date,
    status: 'completed',
    activityType: recordActivityType(record),
    record,
    plannedDate: record.plannedDate,
  };
}

// A harvest outcome counts as a harvest; any other record as other work.
function recordActivityType(record: ListedRecord): CalendarEntry['activityType'] {
  return record.plantOutcome && isHarvest(record.plantOutcome.kind) ? 'harvest' : 'other';
}
