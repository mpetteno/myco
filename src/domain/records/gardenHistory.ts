/*
 * A record: the garden as it stood on a day, with the document it holds. Records are ordered by
 * day, then by the order in which they were saved. See docs/history.md, "Recorded state by date".
 */

import { MAX_NOTES_LENGTH, MAX_TITLE_LENGTH } from '@/domain/fieldLimits';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { english } from '@/shared/i18n/i18n';
import type { Translator } from '@/shared/i18n/i18n';
import { parseDay } from '@/shared/units/days';

import type { PlantOutcome } from './plantOutcomes';

/** What a record changed. */
export type RecordKind = 'layout' | 'bed' | 'planting' | 'mulch';
export type GardenEventDetails = { readonly date: string; readonly title: string; readonly notes: string };

export type GardenEvent = GardenEventDetails & {
  readonly id: string;
  readonly gardenId: string;
  readonly order: number;
  readonly recordedAt: string;
  readonly actorId: string | null;
  /** The record's version: 1 when it was recorded, one more for each correction and for its deletion. */
  readonly eventVersion: number;
  readonly updatedAt?: string;
  readonly kind: RecordKind;
  readonly status?: 'planned' | 'completed';
  readonly bedId?: string;
  readonly plannedDate?: string;
  readonly layoutOnly?: boolean;
  readonly plantOutcome?: PlantOutcome;
};

export type GardenEventSnapshot = GardenEvent & { readonly document: GardenDocument };

export function validateEventDetails(details: GardenEventDetails, t: Translator = english): string | null {
  if (!parseDay(details.date)) return t('validation.eventDate');
  if (!details.title.trim() || details.title.trim().length > MAX_TITLE_LENGTH) return t('validation.eventTitle');
  if (details.notes.length > MAX_NOTES_LENGTH) return t('validation.eventNotes');
  return null;
}

export const compareEvents = (a: GardenEvent, b: GardenEvent): number =>
  a.date.localeCompare(b.date) || a.order - b.order;
