/*
 * Named drafts and planned tasks as the timeline reads them, and the garden on a day: the last
 * record on or before it that is neither planned nor deleted. See docs/history.md.
 */

import type { GardenDocument, SavedGarden } from '@/domain/gardens/gardenDocument';
import type { GardenEvent } from '@/domain/records/gardenHistory';
import { compareEvents } from '@/domain/records/gardenHistory';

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

/** A record as the workspace tells it apart: its id and its version (a record with none is at its first). */
export type RecordVersion = { readonly id: string; readonly eventVersion?: number };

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

/** Whether `a` and `b` are the same record at the same version. */
export const sameRecord = (a: RecordVersion | null | undefined, b: RecordVersion | null | undefined): boolean =>
  !!a && !!b && a.id === b.id && (a.eventVersion ?? 1) === (b.eventVersion ?? 1);

export const latestRecorded = <T extends GardenEvent & { deleted?: boolean }>(
  events: readonly T[],
  date: string,
): T | null =>
  [...events]
    .filter((event) => !event.deleted && event.status !== 'planned' && event.date <= date)
    .sort(compareEvents)
    .at(-1) ?? null;
