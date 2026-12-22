/*
 * An activity, planned or completed: the types and statuses the database accepts, what a list of
 * them shows, and the whole activity as it is opened, revised and completed. See docs/activities.md.
 */

import { MAX_NOTES_LENGTH, MAX_TITLE_LENGTH } from '@/domain/fieldLimits';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { isSeedbedOnlyActivity } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedLine } from '@/domain/seedbed/recordedSeedbed';
import type { Message, TranslationKey } from '@/shared/i18n/i18n';
import { parseDay } from '@/shared/units/days';

import { validateWork } from './activityWork';
import type { WorkItem } from './activityWork';
import type { ActivityChange } from './draftActivityPlan';
import type { GreenManureCut } from './greenManurePlan';
import type { TransplantBatch } from './transplantPositions';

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

/** An activity as it is opened and planned: with its draft, its changes to the garden and what completing it did. */
export type Activity = ListedActivity & {
  readonly plannedSnapshot?: GardenDocument;
  readonly sourceDraftId?: string;
  readonly plannedSourceVersion?: number;
  readonly greenManureSownOn?: string;
  readonly activityChanges?: readonly ActivityChange[];
  readonly transplantBatch?: TransplantBatch;
  readonly completedTransplantPositions?: readonly string[];
  readonly completedTransplantCount?: number;
  readonly completedTransplantSeedbedCount?: number;
  readonly sowingBatchId?: string;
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
