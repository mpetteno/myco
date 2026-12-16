/*
 * Named drafts and planned tasks as the timeline reads them, and the garden on a day: the last
 * record on or before it that is neither planned nor deleted. See docs/history.md.
 */

import { isoDay } from '@/domain/calendar/days';
import type { GardenDocument, SavedGarden } from '@/domain/gardens/gardenDocument';
import type { GardenEvent } from '@/domain/records/gardenHistory';
import { compareEvents, dayKey, parseDay } from '@/domain/records/gardenHistory';

import type { ActivityChange } from './draftActivityPlan';
import type { TransplantBatch } from './transplantPositions';
import type { GardenTask } from './workModel';

export type GardenDraftSummary = {
  readonly id: string;
  readonly gardenId: string;
  readonly title: string;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly closedAt?: string;
  readonly createdBy?: string;
  /** The creator's account email, sent only with the list. */
  readonly creatorLabel?: string;
  /** The creator labels could not be read with the list: the picker says so. */
  readonly creatorLabelMissing?: boolean;
  /** The creator is no longer a member of the garden: the picker says "Former member". */
  readonly creatorLeft?: boolean;
};

export type GardenDraft = GardenDraftSummary & { readonly document: GardenDocument };

export type DraftSource = {
  readonly draftId?: string;
  readonly version: number;
  readonly title: string;
  readonly garden: SavedGarden;
};

export type PlannedTask = GardenTask & {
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

/**
 * A draft loaded or saved alone, with what the list knew of its creator: the database sends the
 * creator fields only with the list, so a draft replacing its list entry keeps them from it.
 */
export function withListedCreator<T extends GardenDraftSummary>(value: T, listed: GardenDraftSummary | undefined): T {
  const known = value.creatorLabel || value.creatorLabelMissing || value.creatorLeft ? value : listed;
  return {
    ...value,
    ...(known?.creatorLabel ? { creatorLabel: known.creatorLabel } : {}),
    ...(known?.creatorLabelMissing ? { creatorLabelMissing: true } : {}),
    ...(known?.creatorLeft ? { creatorLeft: true } : {}),
  };
}

export function formatDraftDate(createdAt: string, locale: string): string {
  return new Date(createdAt).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** A deep copy of what a draft or a record stores. The location stays out: it belongs to the garden. */
export const documentOf = ({ name, dimensions, beds, seedbed, composters }: GardenDocument): GardenDocument => ({
  name,
  dimensions: structuredClone(dimensions),
  beds: structuredClone(beds),
  ...(seedbed ? { seedbed: structuredClone(seedbed) } : {}),
  ...(composters !== undefined ? { composters: structuredClone(composters) } : {}),
});

export const sameDocument = (a: GardenDocument, b: GardenDocument): boolean =>
  JSON.stringify(documentOf({ ...a, composters: a.composters ?? [] })) ===
  JSON.stringify(documentOf({ ...b, composters: b.composters ?? [] }));

export const latestRecorded = <T extends GardenEvent & { deleted?: boolean }>(
  events: readonly T[],
  date = dayKey(),
): T | null =>
  [...events]
    .filter((event) => !event.deleted && event.status !== 'planned' && event.date <= date)
    .sort(compareEvents)
    .at(-1) ?? null;

export function shiftDay(day: string, delta: number): string | null {
  const date = parseDay(day);
  if (!date) return null;
  date.setUTCDate(date.getUTCDate() + delta);
  const value = isoDay(date);
  return parseDay(value) ? value : null;
}

/** The same day number in another month, or that month's last day when it is shorter. */
export function dayInMonth(day: string, month: string): string | null {
  const first = parseDay(`${month}-01`),
    previous = parseDay(day);
  if (!first || !previous) return null;
  const last = new Date(first);
  last.setUTCMonth(last.getUTCMonth() + 1);
  last.setUTCDate(0);
  const date = Math.min(previous.getUTCDate(), last.getUTCDate());
  first.setUTCDate(date);
  return isoDay(first);
}
