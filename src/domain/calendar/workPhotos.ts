/*
 * The photos of work done. An activity keeps them when one stands for the work; otherwise the
 * record does, as for a harvest. Work still planned, or cancelled, has none. See docs/activities.md,
 * "Photos".
 */

import type { CalendarEntry } from './calendarEntries';

/** How many photos work can have, as the database checks too. */
export const MAX_WORK_PHOTOS = 3;

/** The paths of the photos in their order, by the id of the activity or the record they are of. */
export type WorkPhotos = Readonly<Record<string, readonly string[]>>;

/** What photos are of: an activity done, or a record no activity stands for. */
export type PhotographedWork = { readonly kind: 'activity' | 'record'; readonly id: string };

/** What the photos of a calendar's entry are of; nothing for work not done. */
export function photographedWork({ status, activity, record }: CalendarEntry): PhotographedWork | undefined {
  if (status !== 'completed') return undefined;
  if (activity) return { kind: 'activity', id: activity.id };
  return record && { kind: 'record', id: record.id };
}
