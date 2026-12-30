/*
 * A record: the garden as it stood on a day, with its scene. Records are ordered by day, then by
 * the order in which they were saved. See docs/actual-state.md, "Recorded state by date".
 */

import { MAX_NOTES_LENGTH, MAX_TITLE_LENGTH } from '@/domain/fieldLimits';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { Message } from '@/shared/i18n/i18n';
import { parseDay } from '@/shared/units/days';

import type { PlantOutcome } from './plantOutcomes';

/** What a record changed: the garden's layout, or one bed. */
export const recordKinds = ['layout', 'bed'] as const;

export type RecordKind = (typeof recordKinds)[number];

export type RecordDetails = { readonly date: string; readonly title: string; readonly notes: string };

/** What a check of work's details refuses: the message, and the one field it is about when there is one. */
export type DetailsProblem = Message & { readonly field?: keyof RecordDetails };

/** Work as it is recorded: what the record says, and the paths of the photos sent with it. */
export type RecordedWork = RecordDetails & { readonly photoPaths?: readonly string[] };

export type GardenRecord = RecordDetails & {
  readonly id: string;
  readonly gardenId: string;
  readonly order: number;
  readonly recordedAt: string;
  readonly actorId: string | null;
  /** The record's version: 1 when it was recorded, one more for each correction and for its deletion. */
  readonly version: number;
  readonly updatedAt?: string;
  readonly kind: RecordKind;
  readonly bedId?: string;
  readonly plannedDate?: string;
  readonly plantOutcome?: PlantOutcome;
  /** The numbers of the areas of the activity the record completes, which its title shows where it holds the mark (`areaMark.ts`). */
  readonly areaNumbers?: string;
};

export type RecordWithScene = GardenRecord & { readonly scene: GardenDocument };

/**
 * A record as the calendars list it: with the name of its bed, the draft it was made from, by an
 * activity or by recording the draft without scheduling, and marked when it was deleted.
 */
export type ListedRecord = GardenRecord & {
  readonly bedName?: string;
  readonly sourceDraftId?: string;
  readonly deleted: boolean;
};

/** A record as the workspace tells it apart: its id and its version. */
export type RecordVersion = { readonly id: string; readonly version: number };

export function validateRecordDetails(details: RecordDetails): DetailsProblem | null {
  if (!parseDay(details.date)) return { key: 'record.invalidDate', field: 'date' };
  if (!details.title.trim() || details.title.trim().length > MAX_TITLE_LENGTH)
    return { key: 'record.invalidTitle', field: 'title' };
  if (details.notes.length > MAX_NOTES_LENGTH) return { key: 'record.notesLimit', field: 'notes' };
  return null;
}

export const compareRecords = (a: GardenRecord, b: GardenRecord): number =>
  a.date.localeCompare(b.date) || a.order - b.order;

/** Whether `a` and `b` are the same record at the same version. */
export const sameRecord = (a: RecordVersion | null | undefined, b: RecordVersion | null | undefined): boolean =>
  !!a && !!b && a.id === b.id && a.version === b.version;

/** The garden as recorded on `date`: the last record on or before it that was not deleted. */
export const latestRecorded = <T extends GardenRecord & { deleted?: boolean }>(
  records: readonly T[],
  date: string,
): T | null =>
  [...records]
    .filter((record) => !record.deleted && record.date <= date)
    .sort(compareRecords)
    .at(-1) ?? null;
