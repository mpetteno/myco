/*
 * Activities as the calendar lists them: the types and statuses the database accepts, and the
 * one list that joins planned tasks with recorded events. A task and the record that completed
 * it make one entry. Overdue is never stored: it is a planned task whose day has passed.
 * See docs/activities.md.
 */

import { MAX_NOTES_LENGTH, MAX_TITLE_LENGTH } from '@/domain/fieldLimits';
import type { GardenEvent } from '@/domain/records/gardenHistory';
import { isSeedbedOnlyActivity } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedPlanLine } from '@/domain/seedbed/recordedSeedbed';
import type { Message, TranslationKey } from '@/shared/i18n/i18n';
import { parseDay } from '@/shared/units/days';

import type { GreenManureCut } from './greenManurePlan';
import { validateWork } from './taskWork';
import type { WorkItem } from './taskWork';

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
export const taskStatuses = ['planned', 'completed', 'cancelled'] as const;

export type TaskStatus = (typeof taskStatuses)[number];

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

export type TaskDetails = {
  readonly gardenId: string;
  readonly bedId: string;
  readonly activityType: ActivityType;
  readonly plannedDate: string;
  readonly title: string;
  readonly notes: string;
  readonly workRecap?: string;
  readonly workItems?: readonly WorkItem[];
};

export type GardenTask = TaskDetails & {
  readonly id: string;
  readonly order: number;
  readonly version: number;
  readonly bedName?: string;
  readonly areaId?: string;
  readonly areaNumber?: number;
  readonly draftActivity?: boolean;
  readonly recordsLayout?: boolean;
  readonly status: TaskStatus;
  readonly completedDate?: string;
  readonly completedNotes?: string;
  readonly completionEventId?: string;
  readonly greenManureCut?: GreenManureCut;
  readonly seedbedPlan?: readonly SeedbedPlanLine[];
  readonly greenManureSowing?: boolean;
};

export type WorkEvent = GardenEvent & { readonly bedName?: string; readonly deleted: boolean };

export type WorkEntry = {
  readonly id: string;
  readonly gardenId: string;
  readonly bedId?: string;
  readonly bedName?: string;
  readonly title: string;
  readonly notes: string;
  readonly date: string;
  readonly status: WorkStatus;
  readonly activityType: ActivityType;
  readonly task?: GardenTask;
  readonly event?: WorkEvent;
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

export function validateTask(details: TaskDetails): Message | null {
  if (!details.gardenId) return { key: 'calendar.chooseGarden' };
  if (!activityTypes.includes(details.activityType)) return { key: 'calendar.chooseType' };
  if (!parseDay(details.plannedDate)) return { key: 'calendar.invalidDate' };
  if (!details.title.trim() || details.title.trim().length > MAX_TITLE_LENGTH) return { key: 'validation.eventTitle' };
  if (details.notes.length > MAX_NOTES_LENGTH) return { key: 'calendar.notesLimit' };
  if (details.workRecap !== undefined || details.workItems !== undefined)
    return validateWork(details.workRecap ?? '', details.workItems ?? []);
  return null;
}

export const isWorkOnlyCompletion = (task: GardenTask): boolean =>
  !!task.draftActivity && !task.recordsLayout && !isSeedbedOnlyActivity(task.activityType);

/**
 * Tasks and recorded events in one list by date: a completed task shows what its event recorded.
 * `today` is the person's day, which tells planned work from work left undone.
 */
export function combineWork(tasks: readonly GardenTask[], events: readonly WorkEvent[], today: string): WorkEntry[] {
  const byId = new Map(events.map((event) => [event.id, event]));
  const linked = new Set(tasks.map((task) => task.completionEventId).filter(Boolean));
  const result: WorkEntry[] = tasks.map((task) => taskEntry(task, byId, today));
  for (const event of events)
    if (!event.deleted && !event.layoutOnly && !linked.has(event.id)) result.push(eventEntry(event));
  return result.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.event?.order ?? a.task?.order ?? 0) - (b.event?.order ?? b.task?.order ?? 0) ||
      a.id.localeCompare(b.id),
  );
}

/** With no status chosen, cancelled work is left out. */
export function filterWork(entries: readonly WorkEntry[], filters: WorkFilters): WorkEntry[] {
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

// A task as an entry; once completed, it shows what its event recorded.
function taskEntry(task: GardenTask, byId: ReadonlyMap<string, WorkEvent>, today: string): WorkEntry {
  const event = task.completionEventId ? byId.get(task.completionEventId) : undefined;
  const completed = task.status === 'completed';
  return {
    id: `task:${task.id}`,
    gardenId: task.gardenId,
    bedId: task.bedId || undefined,
    bedName: event?.bedName ?? task.bedName,
    title: event?.title ?? task.title,
    notes: event?.notes ?? (completed ? (task.completedNotes ?? '') : task.notes),
    date: completed ? (event?.date ?? task.completedDate ?? task.plannedDate) : task.plannedDate,
    status: task.status === 'planned' && task.plannedDate < today ? 'overdue' : task.status,
    activityType: task.activityType,
    task,
    event: event?.deleted ? undefined : event,
    historyRemoved:
      completed &&
      !isSeedbedOnlyActivity(task.activityType) &&
      !isWorkOnlyCompletion(task) &&
      (!event || event.deleted),
    plannedDate:
      task.activityType === 'seedbed_loss' || task.activityType === 'seedbed_discard' ? undefined : task.plannedDate,
  };
}

// A recorded event no task stands for.
function eventEntry(event: WorkEvent): WorkEntry {
  return {
    id: `event:${event.id}`,
    gardenId: event.gardenId,
    bedId: event.bedId,
    bedName: event.bedName,
    title: event.title,
    notes: event.notes,
    date: event.plantOutcome?.occurredOn ?? event.date,
    status: 'completed',
    activityType: eventActivityType(event),
    event,
    plannedDate: event.plannedDate,
  };
}

// A harvest outcome counts as a harvest; other events by their kind.
function eventActivityType(event: WorkEvent): WorkEntry['activityType'] {
  if (event.plantOutcome && event.plantOutcome.kind !== 'dead') return 'harvest';
  if (event.kind === 'mulch') return 'mulch';
  if (event.kind === 'planting') return 'planting';
  return 'other';
}
