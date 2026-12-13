import { savedMulchPlan } from '@/features/area-editor/areaPlan';
import { plantingWindow, regionalCalendar } from '@/features/catalogue-reference/plantingCalendar';
import type { ReferenceData } from '@/features/catalogue-reference/referenceModel';
import type { GardenSummary } from '@/features/gardens/gardenDocument';
import { compareEvents } from '@/features/history/gardenHistory';
import type { GardenEventSnapshot } from '@/features/history/gardenHistory';
import { isLivingMulch } from '@/features/mulch-catalogue/mulchCatalogue';
import type { MulchType } from '@/features/mulch-catalogue/mulchCatalogue';
import type { PlantSnapshot } from '@/features/planting/plantingPlan';
import { areaPlants } from '@/features/suggestions/groundHistory';

import type { WorkEvent } from './workModel';

type HarvestSource = { role: 'crop'; plant: PlantSnapshot } | { role: 'mulch'; material: MulchType };
export type HarvestBed = { gardenId: string; id: string; name: string };
export type HarvestMatch = HarvestSource & {
  key: string;
  gardenId: string;
  gardenName: string;
  snapshotDate: string;
  beds: HarvestBed[];
};

export function harvestMatchesInMonth(byDay: ReadonlyMap<string, HarvestMatch[]>, month: string) {
  const grouped = new Map<string, { match: HarvestMatch; beds: Map<string, HarvestBed> }>();
  for (const [day, matches] of byDay) {
    if (day.slice(0, 7) !== month) continue;
    for (const match of matches) {
      const beds = grouped.get(match.key)?.beds ?? new Map<string, HarvestBed>();
      for (const bed of match.beds) beds.set(bed.id, bed);
      grouped.set(match.key, { match, beds });
    }
  }
  return [...grouped.values()].map(({ match, beds }) => ({ ...match, beds: [...beds.values()] }));
}

export function harvestSnapshotsByDay(gardenIds: string[], events: WorkEvent[], days: string[], today: string) {
  const byDay = new Map(days.map((day) => [day, [] as WorkEvent[]]));
  for (const id of gardenIds) {
    const history = events
      .filter((event) => event.gardenId === id && !event.deleted && event.status !== 'planned' && event.date <= today)
      .sort(compareEvents);
    let index = 0;
    for (const [day, snapshots] of byDay) {
      while (index < history.length && history[index].date <= day) index++;
      if (index) snapshots.push(history[index - 1]);
    }
  }
  return byDay;
}

export function harvestMatches(
  garden: GardenSummary,
  snapshot: GardenEventSnapshot,
  month: number,
  references: ReferenceData,
) {
  const profileId = regionalCalendar(references, garden.location)?.id;
  if (!profileId) return [];

  const livingCategories = new Set(
    references.mulch_categories.filter((category) => category.code === 'living').map((category) => category.id),
  );
  const matches = new Map<string, HarvestMatch>();
  const outsideSeason = new Set<string>();
  function add(source: HarvestSource, cropId: string, cultivarId: string | undefined, bed: HarvestBed) {
    const key = JSON.stringify([garden.id, source.role, cropId, cultivarId]);
    if (outsideSeason.has(key)) return;
    const existing = matches.get(key);
    if (existing) {
      if (!existing.beds.some((location) => location.id === bed.id)) existing.beds.push(bed);
    } else if (plantingWindow(references, profileId, { id: cropId, cultivarId }, month, ['harvest']).season === 'now') {
      matches.set(key, {
        ...source,
        key,
        gardenId: garden.id,
        gardenName: garden.name,
        snapshotDate: snapshot.date,
        beds: [bed],
      });
    } else {
      outsideSeason.add(key);
    }
  }

  for (const bed of snapshot.document.beds) {
    const location = { gardenId: garden.id, id: bed.id, name: bed.name };
    const plants = bed.areaPlan?.areas.filter((area) => area.purpose === 'crop').flatMap(areaPlants) ?? [];
    for (const plant of plants) add({ role: 'crop', plant }, plant.id, plant.cultivarId, location);
    for (const area of savedMulchPlan(bed)?.areas ?? []) {
      for (const { material } of area.layers) {
        if (
          material.plantTypeId &&
          (isLivingMulch(material) || (material.categoryId && livingCategories.has(material.categoryId)))
        ) {
          add({ role: 'mulch', material }, material.plantTypeId, material.cultivarId ?? undefined, location);
        }
      }
    }
  }
  return [...matches.values()];
}
