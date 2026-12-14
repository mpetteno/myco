import { rowAreas, savedMulchPlan, sowingQuantity, seedLabel } from './areaPlan';
import type { PlanArea, SeedSelection } from './areaPlan';
import { validateAreaPlan } from './areaPlanValidation';
import type { Bed } from './bed';
import type { MulchArea } from './mulchPlan';
import { previewPlanting, areaPlantCounts } from './plantingGeometry';
import type { PlantSnapshot } from './plantingPlan';
import { plantSelectionKey, plantLabel } from './plantingPlan';

/** The totals a garden's recap shows. */
export type GardenRecapTotals = {
  occupiedAreaCm2: number;
  totalPlants: number;
  /** Names of the beds whose plan is not valid. */
  invalidBeds: string[];
  sowings: { id: string; bedName: string; name: string; quantity: number; greenManure: boolean }[];
  mulchAreas: MulchArea[];
  plants: { id: string; name: string; plants: number }[];
};

export function getGardenRecap(
  beds: Bed[],
  labels: {
    plant: (plant: PlantSnapshot) => string;
    seed: (selection: SeedSelection) => string;
    area?: (area: PlanArea) => string;
  } = { plant: plantLabel, seed: seedLabel },
): GardenRecapTotals {
  const byType = new Map<string, { id: string; name: string; plants: number }>();
  const invalidBeds: string[] = [];
  const sowings: { id: string; bedName: string; name: string; quantity: number; greenManure: boolean }[] = [];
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
      for (const area of bed.areaPlan.areas)
        if (area.kind === 'broadcast')
          sowings.push({
            id: `${bed.id}:${area.id}`,
            bedName: bed.name,
            name: labels.seed(area.sowing),
            quantity: sowingQuantity(area).total,
            greenManure: area.purpose === 'green_manure',
          });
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
    rows.forEach((area, index) => {
      for (const component of areaPlantCounts(area, preview, index)) {
        const key = plantSelectionKey(component.plant),
          total = byType.get(key) ?? { id: key, name: labels.plant(component.plant), plants: 0 };
        total.plants += component.plants;
        byType.set(key, total);
      }
    });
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
