/*
 * Activities as the calendar lists them: the types and statuses the database accepts, and the
 * one list that joins activities with records. An activity and the record that completed
 * it make one entry. Overdue is never stored: it is a planned activity whose day has passed.
 * See docs/activities.md.
 */

import { MAX_NOTES_LENGTH, MAX_TITLE_LENGTH } from '@/domain/fieldLimits';
import type { GardenRecord } from '@/domain/records/records';
import { isSeedbedOnlyActivity } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedLine } from '@/domain/seedbed/recordedSeedbed';
import type { Message, TranslationKey } from '@/shared/i18n/i18n';
import { parseDay } from '@/shared/units/days';

import { validateWork } from './activityWork';
import type { WorkItem } from './activityWork';
import type { GreenManureCut } from './greenManurePlan';

export const layoutActivityTypes = ['planting', 'mulch', 'care', 'harvest', 'other'] as const;

export const plannedActivityTypes = [...layoutActivityTypes, 'seedbed_sowing', 'transplant'] as const;

export const activityTypes = ['layout', ...plannedActivityTypes, 'seedbed_loss', 'seedbed_discard'] as const;

export type ActivityType = (typeof activityTypes)[number];

/** The message that names each activity type. */
export const activityTypeLabels = {
  layout: 'timeline.layout',
  planting: 'timeline.planting',
  mulch: 'timeline.mulch',
  care: 'timeline.care',
  harvest: 'timeline.harvest',
  other: 'timeline.other',
  seedbed_sowing: 'timeline.seedbed_sowing',
  transplant: 'timeline.transplant',
  seedbed_loss: 'timeline.seedbed_loss',
  seedbed_discard: 'timeline.seedbed_discard',
} as const satisfies Record<ActivityType, TranslationKey>;

/** What a planned activity can be; a calendar entry is also overdue once its date has passed. */
export const activityStatuses = ['planned', 'completed', 'cancelled'] as const;

export type ActivityStatus = (typeof activityStatuses)[number];

/** The statuses a calendar subscription can include. */
export const calendarStatuses = ['planned', 'completed'] as const;

export type CalendarStatus = (typeof calendarStatuses)[number];

export const workStatuses = ['planned', 'overdue', 'completed', 'cancelled'] as const;

export type WorkStatus = (typeof workStatuses)[number];

/** The message that names each status. */
export const workStatusLabels = {
  planned: 'calendar.statusPlanned',
  overdue: 'timeline.overdue',
  completed: 'timeline.completed',
  cancelled: 'timeline.cancelled',
} as const satisfies Record<WorkStatus, TranslationKey>;

export type ActivityDetails = {
  readonly gardenId: string;
  readonly bedId: string;
  readonly activityType: ActivityType;
  readonly plannedDate: string;
  readonly title: string;
  readonly notes: string;
  readonly workRecap?: string;
  readonly workItems?: readonly WorkItem[];
};

export type ListedActivity = ActivityDetails & {
  readonly id: string;
  readonly order: number;
  readonly version: number;
  readonly bedName?: string;
  readonly areaId?: string;
  readonly areaNumber?: number;
  readonly draftActivity?: boolean;
  readonly recordsLayout?: boolean;
  readonly status: ActivityStatus;
  readonly completedDate?: string;
  readonly completedNotes?: string;
  readonly completionRecordId?: string;
  readonly greenManureCut?: GreenManureCut;
  readonly seedbedLines?: readonly SeedbedLine[];
  readonly greenManureSowing?: boolean;
};

export type ListedRecord = GardenRecord & { readonly bedName?: string; readonly deleted: boolean };

export type CalendarEntry = {
  readonly id: string;
  readonly gardenId: string;
  readonly bedId?: string;
  readonly bedName?: string;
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

export function validateActivity(details: ActivityDetails): Message | null {
  if (!details.gardenId) return { key: 'calendar.chooseGarden' };
  if (!activityTypes.includes(details.activityType)) return { key: 'calendar.chooseType' };
  if (!parseDay(details.plannedDate)) return { key: 'calendar.invalidDate' };
  if (!details.title.trim() || details.title.trim().length > MAX_TITLE_LENGTH) return { key: 'validation.eventTitle' };
  if (details.notes.length > MAX_NOTES_LENGTH) return { key: 'calendar.notesLimit' };
  if (details.workRecap !== undefined || details.workItems !== undefined)
    return validateWork(details.workRecap ?? '', details.workItems ?? []);
  return null;
}

export const isWorkOnlyCompletion = (activity: ListedActivity): boolean =>
  !!activity.draftActivity && !activity.recordsLayout && !isSeedbedOnlyActivity(activity.activityType);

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
  for (const record of records)
    if (!record.deleted && !record.layoutOnly && !linked.has(record.id)) result.push(recordEntry(record));
  return result.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.record?.order ?? a.activity?.order ?? 0) - (b.record?.order ?? b.activity?.order ?? 0) ||
      a.id.localeCompare(b.id),
  );
}

/** With no status chosen, cancelled work is left out. */
export function filterWork(entries: readonly CalendarEntry[], filters: WorkFilters): CalendarEntry[] {
  return entries.filter(
    (entry) =>
      filters.gardenIds.includes(entry.gardenId) &&
      (!filters.bed || `${entry.gardenId}:${entry.bedId}` === filters.bed) &&
      (!filters.status ? entry.status !== 'cancelled' : entry.status === filters.status) &&
      (!filters.activity || entry.activityType === filters.activity) &&
      (!filters.day || entry.date === filters.day) &&
      (filters.allDates || entry.date.startsWith(filters.month)),
  );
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
    title: record?.title ?? activity.title,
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
    title: record.title,
    notes: record.notes,
    date: record.plantOutcome?.occurredOn ?? record.date,
    status: 'completed',
    activityType: recordActivityType(record),
    record,
    plannedDate: record.plannedDate,
  };
}

// A harvest outcome counts as a harvest; other records by their kind.
function recordActivityType(record: ListedRecord): CalendarEntry['activityType'] {
  if (record.plantOutcome && record.plantOutcome.kind !== 'dead') return 'harvest';
  if (record.kind === 'mulch') return 'mulch';
  if (record.kind === 'planting') return 'planting';
  return 'other';
}
