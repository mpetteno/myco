/*
 * A record: the garden as it stood on a day, with the document it holds. Records are ordered by
 * day, then by the order in which they were saved. See docs/history.md, "Recorded state by date".
 */

import { isoDay, yearText } from '@/domain/calendar/days';
import { MAX_NOTES_LENGTH, MAX_TITLE_LENGTH } from '@/domain/fieldLimits';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { english } from '@/shared/i18n/i18n';
import type { Translator } from '@/shared/i18n/i18n';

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
  readonly eventVersion?: number;
  readonly updatedAt?: string;
  readonly kind?: RecordKind;
  readonly status?: 'planned' | 'completed';
  readonly bedId?: string;
  readonly plannedDate?: string;
  readonly layoutOnly?: boolean;
  readonly plantOutcome?: PlantOutcome;
};

export type GardenEventSnapshot = GardenEvent & { readonly document: GardenDocument };

/** Today, or the given moment, as a day in the device's time zone. */
export function dayKey(date = new Date()): string {
  return `${yearText(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Midnight UTC of a real 'YYYY-MM-DD' day from year 1 on; null for anything else. */
export function parseDay(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '0001-01-01') return null;
  const [year, month, day] = value.split('-').map(Number),
    date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(0, 0, 0, 0);
  return isoDay(date) === value ? date : null;
}

export function validateEventDetails(details: GardenEventDetails, t: Translator = english): string | null {
  if (!parseDay(details.date)) return t('validation.eventDate');
  if (!details.title.trim() || details.title.trim().length > MAX_TITLE_LENGTH) return t('validation.eventTitle');
  if (details.notes.length > MAX_NOTES_LENGTH) return t('validation.eventNotes');
  return null;
}

export const compareEvents = (a: GardenEvent, b: GardenEvent): number =>
  a.date.localeCompare(b.date) || a.order - b.order;
