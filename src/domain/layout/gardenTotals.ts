/*
 * The totals of a garden's summary: the footprint of the beds in cm², plants by crop and
 * cultivar, seed to sow in grams and the areas whose mulch is summed up. A bed whose plan is not valid is named
 * and adds its footprint only: nothing is counted from a plan that could not be saved.
 * See docs/planting.md, "Garden summary".
 */

import type { Mutable } from '@/shared/types/mutable';

import { areaKey, sowingQuantity, seedLabel } from './areaPlan';
import type { AreaPlan, PlanArea, SeedSelection } from './areaPlan';
import { validateAreaPlan } from './areaPlanValidation';
import type { Bed } from './bed';
import { addPlantTotals, livingPlants, plantTotalsByCrop, previewPlan } from './planPreview';
import type { PlantTotal } from './planPreview';

// How the summary names seed.
type TotalsLabels = { readonly seed: (selection: SeedSelection) => string };

const defaultLabels: TotalsLabels = { seed: seedLabel };

/** The totals a garden's summary shows. */
export type GardenTotals = {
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
  /** The beds with areas whose plan is valid, to sum up their mulch. */
  readonly plannedBeds: readonly { readonly id: string; readonly name: string; readonly areas: readonly PlanArea[] }[];
  /** The plants of each crop choice, in the order of the beds. */
  readonly crops: readonly PlantTotal[];
};

export function gardenTotals(beds: readonly Bed[], labels: TotalsLabels = defaultLabels): GardenTotals {
  const byType = new Map<string, PlantTotal>();
  const invalidBeds: string[] = [];
  const sowings: Mutable<GardenTotals['sowings'][number]>[] = [];
  const plannedBeds: GardenTotals['plannedBeds'][number][] = [];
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
    const preview = previewPlan(bed.areaPlan, bed);
    if (preview.error) {
      invalidBeds.push(bed.name);
      continue;
    }
    if (bed.areaPlan?.areas.length) plannedBeds.push({ id: bed.id, name: bed.name, areas: bed.areaPlan.areas });
    totalPlants += livingPlants(preview.points);
    for (const total of plantTotalsByCrop(preview)) {
      const known = byType.get(total.id);
      byType.set(total.id, known ? addPlantTotals(known, total) : total);
    }
  }
  return {
    occupiedAreaCm2,
    totalPlants,
    invalidBeds,
    sowings,
    plannedBeds,
    crops: [...byType.values()],
  };
}

// The seed to sow in each broadcast area of a bed.
function bedSowings(bed: Bed, plan: AreaPlan, labels: TotalsLabels): GardenTotals['sowings'] {
  return plan.areas.flatMap((area) =>
    area.kind === 'broadcast'
      ? [
          {
            id: areaKey({ bedId: bed.id, areaId: area.id }),
            bedName: bed.name,
            name: labels.seed(area.sowing),
            quantity: sowingQuantity(area).total,
            greenManure: area.purpose === 'green_manure',
          },
        ]
      : [],
  );
}
