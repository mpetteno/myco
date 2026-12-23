/*
 * The totals of a garden's summary: the footprint of the beds in cm², plants by crop and
 * cultivar, seed to sow in grams and the mulched areas. A bed whose plan is not valid is named
 * and adds its footprint only: nothing is counted from a plan that could not be saved.
 * See docs/planting.md, "Garden summary".
 */

import type { Mutable } from '@/shared/types/mutable';

import { mulchedAreas, sowingQuantity, seedLabel } from './areaPlan';
import type { AreaPlan, PlanArea, SeedSelection } from './areaPlan';
import { validateAreaPlan } from './areaPlanValidation';
import type { Bed } from './bed';
import type { CropSnapshot } from './cropSnapshot';
import { cropLabel } from './cropSnapshot';
import { plantTotalsByCrop, previewPlan } from './planPreview';

// How the summary names plants and seed.
type TotalsLabels = {
  readonly crop: (crop: CropSnapshot) => string;
  readonly seed: (selection: SeedSelection) => string;
};

const defaultLabels: TotalsLabels = { crop: cropLabel, seed: seedLabel };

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
  readonly mulchAreas: readonly PlanArea[];
  readonly crops: readonly { readonly id: string; readonly name: string; readonly plants: number }[];
};

export function gardenTotals(
  beds: readonly Bed[],
  labels: TotalsLabels = defaultLabels,
  locale?: string,
): GardenTotals {
  const byType = new Map<string, { id: string; name: string; plants: number }>();
  const invalidBeds: string[] = [];
  const sowings: Mutable<GardenTotals['sowings'][number]>[] = [];
  const mulchAreas: PlanArea[] = [];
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
    mulchAreas.push(...mulchedAreas(bed.areaPlan));
    const preview = previewPlan(bed.areaPlan, bed);
    if (preview.error) {
      invalidBeds.push(bed.name);
      continue;
    }
    totalPlants += preview.points.length;
    for (const { id, name, plants } of plantTotalsByCrop(preview, labels.crop)) {
      const known = byType.get(id);
      byType.set(id, { id, name: known?.name ?? name, plants: (known?.plants ?? 0) + plants });
    }
  }
  return {
    occupiedAreaCm2,
    totalPlants,
    invalidBeds,
    sowings,
    mulchAreas,
    crops: [...byType.values()].sort((first, second) => first.name.localeCompare(second.name, locale)),
  };
}

// The seed to sow in each broadcast area of a bed.
function bedSowings(bed: Bed, plan: AreaPlan, labels: TotalsLabels): GardenTotals['sowings'] {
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
