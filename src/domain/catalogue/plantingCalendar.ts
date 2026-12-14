/*
 * A garden's regional calendar, found from its country and region, and how a month stands
 * against a crop's entries in it. An entry without months means the work does not apply there;
 * no entry at all means nothing is known. See docs/catalogues.md, "Calendar and location".
 */

import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import type { PlantSnapshot } from '@/domain/layout/plantingPlan';

import { monthInWindow } from './calendarMonths';
import { effectiveCalendar } from './referenceModel';
import type { CalendarProfile, PlantCalendarEntry, ReferenceData } from './referenceModel';
import type { CalendarActivity } from './referenceOptions';

/** How a month stands against a crop's calendar: in its months, outside them, without any month in the
 * region, or without calendar entries at all. */
export type PlantingSeason = 'now' | 'outside' | 'unavailable' | 'unknown';

/** The calendar entries of a crop for some kinds of work, and those open in the month asked about. */
export type PlantingWindow = {
  readonly entries: readonly PlantCalendarEntry[];
  readonly active: readonly PlantCalendarEntry[];
  readonly season: PlantingSeason;
};

export function regionalCalendar(
  references: ReferenceData | null,
  location?: GardenLocation,
): CalendarProfile | undefined {
  const coverage = references?.calendar_coverage.find(
    (row) => row.country_code === location?.countryCode && row.region_code === location?.regionCode,
  );
  return references?.calendar_profiles.find((profile) => profile.id === coverage?.calendar_profile_id);
}

export function plantingWindow(
  references: ReferenceData | null,
  profileId: string | undefined,
  plant: Pick<PlantSnapshot, 'id' | 'cultivarId'>,
  month: number,
  activities: readonly CalendarActivity[],
): PlantingWindow {
  const entries =
    references && profileId
      ? effectiveCalendar(references, plant.id, profileId, plant.cultivarId).filter((entry) =>
          activities.includes(entry.activity),
        )
      : [];
  const windows =
    references?.calendar_windows.filter((window) => entries.some((entry) => entry.id === window.calendar_entry_id)) ??
    [];
  const active = entries.filter((entry) =>
    windows.some(
      (window) => window.calendar_entry_id === entry.id && monthInWindow(month, window.start_month, window.end_month),
    ),
  );
  const season = active.length ? 'now' : !entries.length ? 'unknown' : windows.length ? 'outside' : 'unavailable';
  return { entries, active, season } as const;
}

export function seedbedWindow(
  references: ReferenceData | null,
  location: GardenLocation | undefined,
  plant: Pick<PlantSnapshot, 'id' | 'cultivarId'>,
  month: number,
): PlantingWindow {
  return plantingWindow(references, regionalCalendar(references, location)?.id, plant, month, ['seedbed_sowing']);
}
