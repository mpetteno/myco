/*
 * The photos of work done. An activity keeps them when one stands for the work; otherwise the
 * record does, as for a harvest. Work still planned, or cancelled, has none. A day of work has
 * final photos of its own, of the whole garden and of each bed. See docs/activities.md, "Photos".
 */

import type { CalendarEntry } from './calendarEntries';

/** How many photos work can have, or a day, as the database checks too. */
export const MAX_WORK_PHOTOS = 3;

/** The paths of the photos in their order, by the id of the activity, the record or the day they are of. */
export type WorkPhotos = Readonly<Record<string, readonly string[]>>;

/** What the final photos of a day are of: the whole garden, or one of its beds. */
export type PhotographedDay = {
  readonly kind: 'day';
  readonly id: string;
  readonly day: string;
  readonly bedId?: string;
};

/** What photos are of: an activity done, a record no activity stands for, or a day of work. */
export type PhotographedWork = { readonly kind: 'activity' | 'record'; readonly id: string } | PhotographedDay;

/** A place whose final photos of a day are shown, with the name its bed had. */
export type DayPhotoPlace = { readonly of: PhotographedDay; readonly bedName?: string };

// With one activity, its own photos are those of the day.
const FEWEST_ACTIVITIES = 2;

// What stands between the day and the bed in the id of a bed's photos of a day.
const BED_MARK = ':';

/** What the photos of a calendar's entry are of; nothing for work not done. */
export function photographedWork({ status, activity, record }: CalendarEntry): PhotographedWork | undefined {
  if (status !== 'completed') return undefined;
  if (activity) return { kind: 'activity', id: activity.id };
  return record && { kind: 'record', id: record.id };
}

/** A day of work as its photos name it: the day itself for the whole garden, the day and the bed for a bed. */
export function photographedDay(day: string, bedId?: string): PhotographedDay {
  return bedId ? { kind: 'day', id: `${day}${BED_MARK}${bedId}`, day, bedId } : { kind: 'day', id: day, day };
}

/**
 * The places of a garden whose final photos of `day` are shown: the bed `bedId`, else the whole garden
 * and then the beds that have some. The bed or the garden asked for shows once several activities
 * were completed there that day, or while it has photos. With `everyBed`, the garden shows with
 * every bed worked that day. `entries` are the garden's.
 */
export function dayPhotoPlaces(
  photos: WorkPhotos,
  entries: readonly CalendarEntry[],
  { day, bedId, everyBed = false }: { readonly day: string; readonly bedId?: string; readonly everyBed?: boolean },
): readonly DayPhotoPlace[] {
  const place = (bed: string): DayPhotoPlace => ({
    of: photographedDay(day, bed),
    bedName: entries.find((entry) => entry.bedId === bed)?.bedName,
  });
  const asked = bedId ? place(bedId) : { of: photographedDay(day) };
  const done = entries.filter(
    (entry) => entry.date === day && entry.status === 'completed' && (!bedId || !entry.bedId || entry.bedId === bedId),
  );
  const shown = done.length >= FEWEST_ACTIVITIES || !!photos[asked.of.id]?.length;
  const beds = new Set([
    ...(shown && everyBed ? done.flatMap((entry) => entry.bedId || []) : []),
    ...Object.keys(photos).flatMap((id) => photographedBed(id, day) ?? []),
  ]);
  return [...(shown ? [asked] : []), ...(bedId ? [] : [...beds].map(place).sort(byBedName))];
}

// The bed whose photos of `day` an id names, as `photographedDay` wrote it; nothing for the garden's and for any other id.
function photographedBed(id: string, day: string): string | undefined {
  const start = photographedDay(day).id + BED_MARK;
  return id.startsWith(start) ? id.slice(start.length) : undefined;
}

// Bed 2 before Bed 10.
function byBedName(a: DayPhotoPlace, b: DayPhotoPlace): number {
  return (a.bedName ?? '').localeCompare(b.bedName ?? '', undefined, { numeric: true });
}
