/*
 * The totals of a garden's recap: the footprint of the beds in cm², plants by crop and
 * cultivar, seed to sow in grams and the mulched areas. A bed whose plan is not valid is named
 * and adds its footprint only: nothing is counted from a plan that could not be saved.
 * See docs/planting.md, "Garden recap".
 */

import type { Mutable } from '@/shared/types/mutable';

import { rowAreas, savedMulchPlan, sowingQuantity, seedLabel } from './areaPlan';
import type { BedAreaPlan, PlanArea, SeedSelection } from './areaPlan';
import { validateAreaPlan } from './areaPlanValidation';
import type { Bed } from './bed';
import type { MulchArea } from './mulchPlan';
import { previewPlanting, areaPlantCounts } from './plantingGeometry';
import type { PlantSnapshot } from './plantingPlan';
import { plantSelectionKey, plantLabel } from './plantingPlan';

// The totals a garden's recap shows.
// How the recap names plants, seed and mulched areas.
type RecapLabels = {
  readonly plant: (plant: PlantSnapshot) => string;
  readonly seed: (selection: SeedSelection) => string;
  readonly area?: (area: PlanArea) => string;
};

const defaultLabels: RecapLabels = { plant: plantLabel, seed: seedLabel };

export type GardenRecapTotals = {
  readonly occupiedAreaCm2: number;
  readonly totalPlants: number;
  /** Names of the beds whose plan is not valid. */
  readonly invalidBeds: readonly string[];
  readonly sowings: readonly {
    readonly id: string;
    readonly bedName: string;
    readonly name: string;
    readonly quantity: number;
    readonly greenManure: boolean;
  }[];
  readonly mulchAreas: readonly MulchArea[];
  readonly plants: readonly { readonly id: string; readonly name: string; readonly plants: number }[];
};

export function getGardenRecap(beds: readonly Bed[], labels: RecapLabels = defaultLabels): GardenRecapTotals {
  const byType = new Map<string, { id: string; name: string; plants: number }>();
  const invalidBeds: string[] = [];
  const sowings: Mutable<GardenRecapTotals['sowings'][number]>[] = [];
  const mulchAreas: MulchArea[] = [];
  let occupiedAreaCm2 = 0,
    totalPlants = 0;
  for (const bed of beds) {
    occupiedAreaCm2 += bed.widthCm * bed.lengthCm;
    if (bed.areaPlan) {
      if (validateAreaPlan(bed.areaPlan, bed)) {
        invalidBeds.push(bed.name);
        continue;
      }
      sowings.push(...bedSowings(bed, bed.areaPlan, labels));
    }
    const mulchPlan = savedMulchPlan(bed, labels.area);
    if (mulchPlan) mulchAreas.push(...mulchPlan.areas);
    const rows = rowAreas(bed.areaPlan);
    if (!bed.areaPlan || !rows.length) continue;
    const preview = previewPlanting(bed.areaPlan, bed);
    if (preview.error) {
      invalidBeds.push(bed.name);
      continue;
    }
    totalPlants += preview.points.length;
    rows.forEach((area, index) => addPlantCounts(byType, areaPlantCounts(area, preview, index), labels));
  }
  return {
    occupiedAreaCm2,
    totalPlants,
    invalidBeds,
    sowings,
    mulchAreas,
    plants: [...byType.values()].sort((first, second) => first.name.localeCompare(second.name)),
  };
}

// The seed to sow in each broadcast area of a bed.
function bedSowings(bed: Bed, plan: BedAreaPlan, labels: RecapLabels): GardenRecapTotals['sowings'] {
  return plan.areas.flatMap((area) =>
    area.kind === 'broadcast'
      ? [
          {
            id: `${bed.id}:${area.id}`,
            bedName: bed.name,
            name: labels.seed(area.sowing),
            quantity: sowingQuantity(area).total,
            greenManure: area.purpose === 'green_manure',
          },
        ]
      : [],
  );
}

// Adds an area's plants to the totals by crop and cultivar.
function addPlantCounts(
  byType: Map<string, { id: string; name: string; plants: number }>,
  counts: readonly { plant: PlantSnapshot; plants: number }[],
  labels: RecapLabels,
): void {
  for (const component of counts) {
    const key = plantSelectionKey(component.plant),
      total = byType.get(key) ?? { id: key, name: labels.plant(component.plant), plants: 0 };
    total.plants += component.plants;
    byType.set(key, total);
  }
}
