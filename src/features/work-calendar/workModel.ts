import { english } from '../../shared/i18n/i18n';
import type { Translator } from '../../shared/i18n/i18n';
import { dayKey, parseDay } from '../history/gardenHistory';
import type { GardenEvent } from '../history/gardenHistory';
import { isSeedbedOnlyActivity } from '../seedbed/recordedSeedbed';
import type { SeedbedPlanLine } from '../seedbed/recordedSeedbed';
import { validateWork } from './taskWork';
import type { WorkItem } from './taskWork';

export const layoutActivityTypes = ['planting', 'mulch', 'care', 'harvest', 'other'] as const;
export const plannedActivityTypes = [...layoutActivityTypes, 'seedbed_sowing', 'transplant'] as const;
export const activityTypes = [
  'layout',
  ...plannedActivityTypes,
  'seedbed_loss',
  'seedbed_discard',
  'prepare_ground',
  'apply_product',
] as const;
export type ActivityType = (typeof activityTypes)[number];
export const activityLabels: Record<ActivityType, string> = {
  layout: 'Layout work',
  planting: 'Planting',
  mulch: 'Mulch',
  care: 'Care',
  harvest: 'Harvest',
  other: 'Other',
  seedbed_sowing: 'Seedbed sowing',
  transplant: 'Transplant',
  seedbed_loss: 'Seedbed loss',
  seedbed_discard: 'Seedbed discard',
  prepare_ground: 'Prepare ground',
  apply_product: 'Apply product',
};
export type TaskDetails = {
  gardenId: string;
  bedId: string;
  activityType: ActivityType;
  plannedDate: string;
  title: string;
  notes: string;
  workRecap?: string;
  workItems?: WorkItem[];
};
export type GardenTask = TaskDetails & {
  id: string;
  order: number;
  version: number;
  bedName?: string;
  areaId?: string;
  areaNumber?: number;
  draftActivity?: boolean;
  recordsLayout?: boolean;
  status: 'planned' | 'completed' | 'cancelled';
  completedDate?: string;
  completedNotes?: string;
  completionEventId?: string;
  greenManureCut?: GreenManureCut;
  seedbedPlan?: SeedbedPlanLine[];
  greenManureSowing?: boolean;
};
export type WorkEvent = GardenEvent & { bedName?: string; deleted: boolean };
export type WorkEntry = {
  id: string;
  gardenId: string;
  bedId?: string;
  bedName?: string;
  title: string;
  notes: string;
  date: string;
  status: 'planned' | 'overdue' | 'completed' | 'cancelled';
  activityType: ActivityType;
  task?: GardenTask;
  event?: WorkEvent;
  historyRemoved?: boolean;
  plannedDate?: string;
};

export function validateTask(details: TaskDetails, t: Translator = english) {
  if (!details.gardenId) return t('calendar.chooseGarden');
  if (!activityTypes.includes(details.activityType)) return t('calendar.chooseType');
  if (!parseDay(details.plannedDate)) return t('calendar.invalidDate');
  if (!details.title.trim() || details.title.trim().length > 120) return t('validation.eventTitle');
  if (details.notes.length > 2000) return t('calendar.notesLimit');
  if (details.workRecap !== undefined || details.workItems !== undefined)
    return validateWork(details.workRecap ?? '', details.workItems ?? [], t);
  return null;
}
export const isWorkOnlyCompletion = (task: GardenTask) =>
  !!task.draftActivity && !task.recordsLayout && !isSeedbedOnlyActivity(task.activityType);

export function combineWork(
  tasks: GardenTask[],
  events: WorkEvent[],
  today = dayKey(),
  titleFor?: (task: GardenTask, stored: string) => string,
): WorkEntry[] {
  const byId = new Map(events.map((event) => [event.id, event]));
  const linked = new Set(tasks.map((task) => task.completionEventId).filter(Boolean));
  const result: WorkEntry[] = tasks.map((task) => {
    const event = task.completionEventId ? byId.get(task.completionEventId) : undefined;
    const completed = task.status === 'completed';
    const storedTitle = event?.title ?? task.title;
    return {
      id: `task:${task.id}`,
      gardenId: task.gardenId,
      bedId: task.bedId || undefined,
      bedName: event?.bedName ?? task.bedName,
      title: titleFor?.(task, storedTitle) ?? storedTitle,
      notes: event?.notes ?? (completed ? (task.completedNotes ?? '') : task.notes),
      date: completed ? (event?.date ?? task.completedDate!) : task.plannedDate,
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
  });
  for (const event of events)
    if (!event.deleted && !event.layoutOnly && !linked.has(event.id))
      result.push({
        id: `event:${event.id}`,
        gardenId: event.gardenId,
        bedId: event.bedId,
        bedName: event.bedName,
        title: event.title,
        notes: event.notes,
        date: event.plantOutcome?.occurredOn ?? event.date,
        status: 'completed',
        activityType:
          event.plantOutcome && event.plantOutcome.kind !== 'dead'
            ? 'harvest'
            : event.kind === 'mulch'
              ? 'mulch'
              : event.kind === 'planting'
                ? 'planting'
                : 'other',
        event,
        plannedDate: event.plannedDate,
      });
  return result.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.event?.order ?? a.task?.order ?? 0) - (b.event?.order ?? b.task?.order ?? 0) ||
      a.id.localeCompare(b.id),
  );
}
export type WorkFilters = {
  gardenIds: string[];
  bed: string;
  status: string;
  activity: string;
  month: string;
  day: string;
  allDates: boolean;
};
export function filterWork(entries: WorkEntry[], filters: WorkFilters) {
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
import type { GreenManureCut } from '../garden-timeline/greenManurePlan';
