/*
 * The colour of each crop: one number per crop and cultivar, shared by every bed, area and
 * pattern of a garden. It is worked out from the crops' identifiers alone, so it is never saved
 * and does not depend on the order of beds or areas. It may pass the end of the palette.
 * See docs/mixed-crop-planting.md, "Pattern choices".
 */

import { canvasPalettes } from '@/shared/theme/canvasPalette';

import type { BedAreaPlan } from './areaPlan';
import type { Bed } from './bed';
import type { PlantSnapshot } from './plantingPlan';
import type { RowPattern } from './rowPattern';
import { patternComponents } from './rowPattern';

// Spreads the keys of crops over the colours; any odd prime does.
const HASH_MULTIPLIER = 31;

/** What tells one crop or cultivar apart when colours are assigned. */
export type CropIdentity = Pick<PlantSnapshot, 'id' | 'cultivarId'>;
export type CropColorMap = ReadonlyMap<string, number>;

/**
 * The key a crop's colour is worked out from: its plant and its cultivar. The colour is a sum
 * over this text, so a change to it changes the colour of every crop on every canvas.
 */
export const cropColorKey = (plant: CropIdentity): string => JSON.stringify([plant.id, plant.cultivarId ?? null]);

/** One assignment per crop/cultivar in the scope. Child drafts retain the garden's
 * existing assignments and allocate unused indices for their additional crops. */
export function createCropColorMap(plants: Iterable<CropIdentity>, inherited?: CropColorMap): Map<string, number> {
  const colors = new Map(inherited),
    used = new Set(colors.values());
  const keys = [...new Set([...plants].filter((plant) => plant.id).map(cropColorKey))].sort();
  for (const key of keys) {
    if (colors.has(key)) continue;
    let hash = 0;
    for (const char of key) hash = (hash * HASH_MULTIPLIER + char.charCodeAt(0)) >>> 0;
    let index = hash % canvasPalettes.light.mixedPlants.length;
    while (used.has(index)) index++;
    used.add(index);
    colors.set(key, index);
  }
  return colors;
}

export function patternComponentColors(pattern: RowPattern, scope?: CropColorMap): Map<string, number> {
  const entries = patternComponents(pattern),
    colors = createCropColorMap(
      entries.map((entry) => entry.crop),
      scope,
    );
  return new Map(
    entries.filter((entry) => entry.crop.id).map((entry) => [entry.id, colors.get(cropColorKey(entry.crop))!]),
  );
}

/** Colours for the crops of a plan's rows. */
export function plantingPlanColors(plan: BedAreaPlan, inherited?: CropColorMap): Map<string, number> {
  return createCropColorMap(
    plan.areas.flatMap((area) =>
      area.kind === 'rows' ? patternComponents(area.pattern).map((entry) => entry.crop) : [],
    ),
    inherited,
  );
}

export function gardenCropIdentities(beds: readonly Bed[]): CropIdentity[] {
  return beds.flatMap((bed) => {
    const crops: CropIdentity[] = [];
    for (const area of bed.areaPlan?.areas ?? []) {
      if (area.kind === 'rows') crops.push(...patternComponents(area.pattern).map((entry) => entry.crop));
      if (area.kind === 'broadcast')
        crops.push(
          ...(area.sowing.kind === 'crop'
            ? [area.sowing.crop]
            : area.sowing.mixture.components.map((entry) => entry.crop)),
        );
      for (const layer of area.mulch)
        if (layer.material.cropId)
          crops.push({ id: layer.material.cropId, cultivarId: layer.material.cultivarId ?? undefined });
    }
    return crops;
  });
}
