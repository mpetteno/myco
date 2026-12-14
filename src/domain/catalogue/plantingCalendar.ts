import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import type { PlantSnapshot } from '@/domain/layout/plantingPlan';

import { monthInWindow } from './calendarMonths';
import { effectiveCalendar } from './referenceModel';
import type { ReferenceData } from './referenceModel';
import type { CalendarActivity } from './referenceOptions';

export function regionalCalendar(references: ReferenceData | null, location?: GardenLocation) {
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
) {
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
) {
  return plantingWindow(references, regionalCalendar(references, location)?.id, plant, month, ['seedbed_sowing']);
}
