/*
 * A garden's regional calendar, found from its country and region, and the one lookup of a
 * crop's entries in it and their months. An entry without months means the work does not apply
 * there; no entry at all means nothing is known. See docs/catalogues.md, "Calendar and location".
 */

import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';

import { monthInWindow } from './calendarMonths';
import { effectiveCalendar } from './cropGuidance';
import type { CalendarActivity } from './referenceOptions';
import type { CalendarProfile, CalendarWindow, PlantCalendarEntry, ReferenceTablesWithCrops } from './referenceTables';

const plantingSeasons = ['now', 'outside', 'unavailable', 'unknown'] as const;

/** How a month stands against a crop's calendar: in its months, outside them, without any month in the
 * region, or without calendar entries at all. */
export type PlantingSeason = (typeof plantingSeasons)[number];

const plantingCalendarStatuses = ['known', 'unavailable', 'unknown'] as const;

/** Whether a crop's calendar has months: known with some, unavailable with entries and none, unknown without entries. */
export type PlantingCalendarStatus = (typeof plantingCalendarStatuses)[number];

/** A crop's entries for some kinds of work in a regional calendar, and their months. */
export type CropCalendar = {
  readonly entries: readonly PlantCalendarEntry[];
  readonly status: PlantingCalendarStatus;
  /** The month windows of one of its entries. */
  readonly windows: (entry: PlantCalendarEntry) => readonly CalendarWindow[];
  /** Whether the month is in a window of `entry`, or of any of its entries. */
  readonly contains: (month: number, entry?: PlantCalendarEntry) => boolean;
};

/** The catalogue and the regional calendar profile to read a crop's months from. */
export type CalendarSource = {
  readonly references: ReferenceTablesWithCrops | null;
  readonly profileId: string | undefined;
};

/** The calendar entries of a crop for some kinds of work, and those open in the month asked about. */
export type PlantingWindow = {
  readonly entries: readonly PlantCalendarEntry[];
  readonly active: readonly PlantCalendarEntry[];
  readonly season: PlantingSeason;
};

export function regionalCalendar(
  references: ReferenceTablesWithCrops | null,
  location?: GardenLocation,
): CalendarProfile | undefined {
  const coverage = references?.calendar_coverage.find(
    (row) => row.country_code === location?.countryCode && row.region_code === location?.regionCode,
  );
  return references?.calendar_profiles.find((profile) => profile.id === coverage?.calendar_profile_id);
}

/** A crop's entries for the kinds of work in `activities`, a cultivar's own in place of its crop's, and their months. */
export function cropCalendar(
  { references, profileId }: CalendarSource,
  crop: Pick<CropSnapshot, 'id' | 'cultivarId'>,
  activities: readonly CalendarActivity[],
): CropCalendar {
  const entries =
    references && profileId
      ? effectiveCalendar(references, crop.id, profileId, crop.cultivarId).filter((entry) =>
          activities.includes(entry.activity),
        )
      : [];
  const all =
    references?.calendar_windows.filter((window) => entries.some((entry) => entry.id === window.calendar_entry_id)) ??
    [];
  const windows = (entry: PlantCalendarEntry) => all.filter((window) => window.calendar_entry_id === entry.id);
  return {
    entries,
    status: calendarStatus(entries.length, all.length),
    windows,
    contains: (month, entry) =>
      (entry ? windows(entry) : all).some((window) => monthInWindow(month, window.start_month, window.end_month)),
  };
}

export function plantingWindow(
  source: CalendarSource,
  crop: Pick<CropSnapshot, 'id' | 'cultivarId'>,
  month: number,
  activities: readonly CalendarActivity[],
): PlantingWindow {
  return seasonWindow(source, crop, [month], activities);
}

/** As `plantingWindow`, for a stretch of months: an entry open in any of them counts. */
export function seasonWindow(
  source: CalendarSource,
  crop: Pick<CropSnapshot, 'id' | 'cultivarId'>,
  months: readonly number[],
  activities: readonly CalendarActivity[],
): PlantingWindow {
  const calendar = cropCalendar(source, crop, activities);
  const active = calendar.entries.filter((entry) => months.some((month) => calendar.contains(month, entry)));
  return { entries: calendar.entries, active, season: plantingSeason(calendar.status, active.length) };
}

export function seedbedWindow(
  references: ReferenceTablesWithCrops | null,
  location: GardenLocation | undefined,
  crop: Pick<CropSnapshot, 'id' | 'cultivarId'>,
  month: number,
): PlantingWindow {
  return plantingWindow({ references, profileId: regionalCalendar(references, location)?.id }, crop, month, [
    'seedbed_sowing',
  ]);
}

// Counts of a crop's entries and of their windows in the region.
function calendarStatus(entries: number, windows: number): PlantingCalendarStatus {
  if (windows) return 'known';
  return entries ? 'unavailable' : 'unknown';
}

// How the month stands, from the calendar's status and the count of its entries open in the month.
function plantingSeason(status: PlantingCalendarStatus, active: number): PlantingSeason {
  if (active) return 'now';
  return status === 'known' ? 'outside' : status;
}
