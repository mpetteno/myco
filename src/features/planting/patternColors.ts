import { canvasPalette } from '../appearance/canvasPalette';
import type { RowPattern } from './rowPattern';
import { patternComponents } from './rowPattern';
import type { PlantingArea, PlantSnapshot, BedPlantingPlan } from './plantingPlan';
import type { Bed } from '../beds/bed';

type CropIdentity = Pick<PlantSnapshot, 'id' | 'cultivarId'>;
export type CropColorMap = ReadonlyMap<string, number>;
export const cropColorKey = (plant: CropIdentity) => JSON.stringify([plant.id, plant.cultivarId ?? null]);

export const mixedCropColor = (index: number, dark: boolean) => {
  const colors = canvasPalette(dark).mixedPlants;
  if (index < colors.length) return colors[index];
  // Continue beyond the named palette instead of reusing a colour every eight crops.
  const hue = ((index - colors.length) * 137.50776405 + 25) % 360;
  const saturation = 38 + (index % 3) * 6;
  const lightness = dark ? 74 + (index % 2) * 4 : 24 + (index % 2) * 3;
  return `hsl(${hue.toFixed(5)} ${saturation}% ${lightness}%)`;
};

/** One assignment per crop/cultivar in the scope. Child drafts retain the garden's
 * existing assignments and allocate unused indices for their additional crops. */
export function createCropColorMap(plants: Iterable<CropIdentity>, inherited?: CropColorMap): Map<string, number> {
  const colors = new Map(inherited), used = new Set(colors.values());
  const keys = [...new Set([...plants].filter(plant => plant.id).map(cropColorKey))].sort();
  for (const key of keys) {
    if (colors.has(key)) continue;
    let hash = 0;
    for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
    let index = hash % canvasPalette(false).mixedPlants.length;
    while (used.has(index)) index++;
    used.add(index); colors.set(key,index);
  }
  return colors;
}

export function patternComponentColors(pattern: RowPattern, scope?: CropColorMap): Map<string, number> {
  const entries = patternComponents(pattern), colors = createCropColorMap(entries.map(entry=>entry.plant),scope);
  return new Map(entries.filter(entry=>entry.plant.id).map(entry=>[entry.id,colors.get(cropColorKey(entry.plant))!]));
}

export function plantingAreaColors(area: PlantingArea, scope?: CropColorMap): Map<string, number> {
  return patternComponentColors(area.pattern ?? {kind:'single',plant:area.plant,plantSpacingCm:area.plantSpacingCm},scope);
}

export function plantingPlanColors(plan: BedPlantingPlan, inherited?: CropColorMap): Map<string, number> {
  return createCropColorMap(plan.areas.flatMap(area=>area.pattern?patternComponents(area.pattern).map(entry=>entry.plant):[area.plant]),inherited);
}

export function gardenCropIdentities(beds: readonly Bed[]): CropIdentity[] {
  return beds.flatMap(bed=>{
    const crops: CropIdentity[] = [];
    if (bed.areaPlan) for (const area of bed.areaPlan.areas) {
      if (area.kind==='rows') crops.push(...('pattern' in area?patternComponents(area.pattern).map(entry=>entry.plant):[area.plant]));
      if (area.kind==='broadcast') crops.push(...(area.sowing.kind==='crop'?[area.sowing.plant]:area.sowing.mixture.components.map(entry=>entry.plant)));
      for (const layer of area.mulch) if(layer.material.plantTypeId) crops.push({id:layer.material.plantTypeId,cultivarId:layer.material.cultivarId??undefined});
    } else {
      crops.push(...(bed.plantingPlan?.areas.map(area=>area.plant)??[]));
      for (const area of bed.mulchPlan?.areas??[]) for (const layer of area.layers) if(layer.material.plantTypeId) crops.push({id:layer.material.plantTypeId,cultivarId:layer.material.cultivarId??undefined});
    }
    return crops;
  });
}
