/*
 * The seasonal guidance's list: which crops are planted in the garden, the activities shown (the
 * seedbed only outside a garden), and each crop and cultivar with the calendar entries of the
 * chosen profile that match the filters, sorted by name.
 */

import { areaCrops } from '@/domain/advice/groundHistory';
import { monthInWindow } from '@/domain/catalogue/calendarMonths';
import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import { cropCalendar } from '@/domain/catalogue/plantingCalendar';
import type { CalendarActivity } from '@/domain/catalogue/referenceOptions';
import type { CalendarWindow, ReferenceTablesWithCrops, ReferenceRow } from '@/domain/catalogue/referenceTables';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { areaPlanFromBed } from '@/domain/layout/areaPlan';
import type { PlanArea } from '@/domain/layout/areaPlan';
import type {
  SeasonalFilterValues,
  CalendarOwner,
} from '@/features/catalogue/seasonal-guidance/types/seasonalGuidance';

/** What the list of crops is worked out from. */
export type CalendarQuery = {
  readonly references: ReferenceTablesWithCrops;
  readonly display: CatalogueText;
  readonly locale: string;
  /** The calendar profile shown, or empty when there is none. */
  readonly profileId: string;
  readonly activities: readonly CalendarActivity[];
  /** The crops planted in the garden. */
  readonly planted: ReadonlySet<string>;
  readonly filters: SeasonalFilterValues;
};

/** The activities the calendar offers: seedbed sowing only outside a garden. */
export function offeredActivities(inGarden: boolean): CalendarActivity[] {
  const activities: CalendarActivity[] = ['direct_sowing', 'transplant', 'harvest'];
  if (!inGarden) activities.unshift('seedbed_sowing');
  return activities;
}

/** The ids of the crops sown or planted in the garden's beds, mixtures included. */
export function plantedCropIds(garden: GardenDocument | undefined): Set<string> {
  const planted = new Set<string>();
  for (const bed of garden?.beds ?? [])
    for (const area of areaPlanFromBed(bed).areas) for (const id of areaCropIds(area)) planted.add(id);
  return planted;
}

/** The month windows of one calendar entry. */
export function entryWindows(references: ReferenceTablesWithCrops, entry: ReferenceRow): CalendarWindow[] {
  return references.calendar_windows.filter((window) => window.calendar_entry_id === entry.id);
}

/** Whether a calendar entry can be done in a month. */
export function activeInMonth(references: ReferenceTablesWithCrops, entry: ReferenceRow, month: number): boolean {
  return entryWindows(references, entry).some((window) => monthInWindow(month, window.start_month, window.end_month));
}

/** Each crop and cultivar whose name matches the search, with its matching entries; those without any are left out. */
export function calendarOwners(query: CalendarQuery): CalendarOwner[] {
  const { references, locale, profileId, activities, planted, filters } = query;
  const search = filters.search.trim().toLocaleLowerCase(locale);
  return ownersOf(query)
    .filter(
      (owner) =>
        owner.name.toLocaleLowerCase(locale).includes(search) && (!filters.gardenOnly || planted.has(owner.cropId)),
    )
    .map((owner) => {
      const calendar = cropCalendar(
        { references, profileId },
        { id: owner.cropId, cultivarId: owner.cultivarId },
        activities,
      );
      return {
        ...owner,
        entries: calendar.entries.filter(
          (entry) =>
            (!filters.activity || entry.activity === filters.activity) &&
            (filters.annual || calendar.contains(filters.month, entry)),
        ),
      };
    })
    .filter((owner) => owner.entries.length)
    .sort((a, b) => a.name.localeCompare(b.name, locale));
}

function areaCropIds(area: PlanArea): string[] {
  if (area.kind === 'rows') return areaCrops(area).map((crop) => crop.id);
  if (area.kind !== 'broadcast') return [];
  if (area.sowing.kind === 'crop') return [area.sowing.crop.id];
  return area.sowing.mixture.components.map((component) => component.crop.id);
}

// Every crop, then its cultivars that have calendar entries of their own.
function ownersOf({ references, display }: CalendarQuery): Omit<CalendarOwner, 'entries'>[] {
  return references.plantCatalogue.crops.flatMap((crop) => {
    const cropName = display.field('crops', { id: crop.id }, 'name', crop.name);
    return [
      { cropId: crop.id, cultivarId: undefined, name: cropName },
      ...(references.plantCatalogue.cultivars ?? [])
        .filter(
          (cultivar) =>
            cultivar.cropId === crop.id &&
            references.plant_calendar_entries.some((entry) => entry.cultivar_id === cultivar.id),
        )
        .map((cultivar) => ({
          cropId: crop.id,
          cultivarId: cultivar.id,
          name: `${cropName} · ${display.field('plant_cultivars', { id: cultivar.id }, 'name', cultivar.name)}`,
        })),
    ];
  });
}
