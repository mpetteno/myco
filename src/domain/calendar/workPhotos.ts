/*
 * The photo of work done. An activity keeps it when one stands for the work; otherwise the record
 * does, as for a harvest. Work still planned, or cancelled, has none. See docs/activities.md,
 * "Photos".
 */

import type { CalendarEntry } from './calendarEntries';

/** The path of each photo, by the id of the activity or the record it is of. */
export type WorkPhotos = Readonly<Record<string, string>>;

/** What a photo is of: an activity done, or a record no activity stands for. */
export type PhotographedWork = { readonly kind: 'activity' | 'record'; readonly id: string };

/** What the photo of a calendar's entry is of; nothing for work not done. */
export function photographedWork({ status, activity, record }: CalendarEntry): PhotographedWork | undefined {
  if (status !== 'completed') return undefined;
  if (activity) return { kind: 'activity', id: activity.id };
  return record && { kind: 'record', id: record.id };
}
