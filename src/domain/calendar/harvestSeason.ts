/*
 * What is in harvest season: the crops and living mulch of the recorded garden whose regional
 * calendar has a harvest month open. A day uses the last record on or before it, a future day
 * the last record as of today, and a garden without a regional calendar matches nothing.
 * See docs/activities.md, "Preparation, maintenance and harvest".
 */

import type { ListedRecord } from '@/domain/activities/activities';
import { areaCrops } from '@/domain/advice/groundHistory';
import { isLivingMulch } from '@/domain/catalogue/mulchCatalogue';
import type { MulchType } from '@/domain/catalogue/mulchCatalogue';
import { plantingWindow, regionalCalendar } from '@/domain/catalogue/plantingCalendar';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceModel';
import type { GardenListItem } from '@/domain/gardens/gardenDocument';
import { mulchedAreas } from '@/domain/layout/areaPlan';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { compareRecords } from '@/domain/records/records';
import type { RecordWithScene } from '@/domain/records/records';
import type { Mutable } from '@/shared/types/mutable';
import { monthOf } from '@/shared/units/days';

type HarvestSource =
  | { readonly role: 'crop'; readonly crop: CropSnapshot }
  | { readonly role: 'mulch'; readonly material: MulchType };

export type HarvestBed = { readonly gardenId: string; readonly id: string; readonly name: string };

export type HarvestMatch = HarvestSource & {
  readonly key: string;
  readonly gardenId: string;
  readonly gardenName: string;
  readonly recordDate: string;
  readonly beds: readonly HarvestBed[];
};

/** For each asked day, the records that say what stands in the gardens on it. */
export type RecordsByDay = ReadonlyMap<string, readonly ListedRecord[]>;

export function harvestMatchesInMonth(
  byDay: ReadonlyMap<string, readonly HarvestMatch[]>,
  month: string,
): HarvestMatch[] {
  const grouped = new Map<string, { match: HarvestMatch; beds: Map<string, HarvestBed> }>();
  for (const [day, matches] of byDay) {
    if (monthOf(day) !== month) continue;
    for (const match of matches) {
      const beds = grouped.get(match.key)?.beds ?? new Map<string, HarvestBed>();
      for (const bed of match.beds) beds.set(bed.id, bed);
      grouped.set(match.key, { match, beds });
    }
  }
  return [...grouped.values()].map(({ match, beds }) => ({ ...match, beds: [...beds.values()] }));
}

/**
 * The latest record of each garden on or before each of `days`, which must be in order, earliest
 * first: one walk through each garden's records serves them all. The map keeps the days' order,
 * which the month's matches are read in.
 */
export function harvestRecordsByDay(
  gardenIds: readonly string[],
  records: readonly ListedRecord[],
  days: readonly string[],
  today: string,
): RecordsByDay {
  const byDay = new Map(days.map((day) => [day, [] as ListedRecord[]]));
  for (const id of gardenIds) {
    const history = records
      .filter(
        (record) => record.gardenId === id && !record.deleted && record.status !== 'planned' && record.date <= today,
      )
      .sort(compareRecords);
    let index = 0;
    for (const [day, dayRecords] of byDay) {
      while (index < history.length && history[index].date <= day) index++;
      if (index) dayRecords.push(history[index - 1]);
    }
  }
  return byDay;
}

export function harvestMatches(
  garden: GardenListItem,
  record: RecordWithScene,
  month: number,
  references: ReferenceTablesWithCrops,
): HarvestMatch[] {
  const profileId = regionalCalendar(references, garden.location)?.id;
  if (!profileId) return [];

  const livingCategories = new Set(
    references.mulch_categories.filter((category) => category.code === 'living').map((category) => category.id),
  );
  const matches = new Map<string, Mutable<HarvestMatch>>();
  const outsideSeason = new Set<string>();
  function addMatch(source: HarvestSource, cropId: string, cultivarId: string | undefined, bed: HarvestBed) {
    const key = JSON.stringify([garden.id, source.role, cropId, cultivarId]);
    if (outsideSeason.has(key)) return;
    const existing = matches.get(key);
    if (existing) {
      if (!existing.beds.some((location) => location.id === bed.id)) existing.beds.push(bed);
    } else if (
      plantingWindow({ references, profileId }, { id: cropId, cultivarId }, month, ['harvest']).season === 'now'
    ) {
      matches.set(key, {
        ...source,
        key,
        gardenId: garden.id,
        gardenName: garden.name,
        recordDate: record.date,
        beds: [bed],
      });
    } else {
      outsideSeason.add(key);
    }
  }

  for (const bed of record.scene.beds) {
    const location = { gardenId: garden.id, id: bed.id, name: bed.name };
    const crops = bed.areaPlan?.areas.filter((area) => area.purpose === 'crop').flatMap(areaCrops) ?? [];
    for (const crop of crops) addMatch({ role: 'crop', crop }, crop.id, crop.cultivarId, location);
    const materials = mulchedAreas(bed.areaPlan).flatMap((area) => area.mulch.map((layer) => layer.material));
    for (const material of materials) {
      if (
        material.cropId &&
        (isLivingMulch(material) || (material.categoryId && livingCategories.has(material.categoryId)))
      )
        addMatch({ role: 'mulch', material }, material.cropId, material.cultivarId ?? undefined, location);
    }
  }
  return [...matches.values()];
}
