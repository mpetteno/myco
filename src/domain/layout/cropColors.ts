/*
 * The colour of each crop: one number per crop and cultivar, shared by every bed, area and
 * pattern of a garden. It is worked out from the crops' identifiers alone, so it is never saved
 * and does not depend on the order of beds or areas. It may pass the end of the palette.
 * See docs/mixed-crop-planting.md, "Pattern choices".
 */

import { canvasPalettes } from '@/shared/theme/canvasPalette';

import type { Bed } from './bed';
import type { CropSnapshot } from './cropSnapshot';
import { patternComponents } from './rowPattern';

// Spreads the keys of crops over the colours; any odd prime does.
const HASH_MULTIPLIER = 31;

/** What tells one crop or cultivar apart when colours are assigned. */
export type CropColorIdentity = Pick<CropSnapshot, 'id' | 'cultivarId'>;
export type CropColorMap = ReadonlyMap<string, number>;

/**
 * The key a crop's colour is worked out from: its plant and its cultivar. The colour is a sum
 * over this text, so a change to it changes the colour of every crop on every canvas.
 */
export const cropColorKey = (crop: CropColorIdentity): string => JSON.stringify([crop.id, crop.cultivarId ?? null]);

/** The colour keys of the crops that have been chosen, each once, sorted, as createCropColorMap takes them. */
export const cropColorKeys = (crops: Iterable<CropColorIdentity>): string[] =>
  [...new Set([...crops].filter((crop) => crop.id).map(cropColorKey))].sort();

/** One assignment per crop/cultivar key in the scope, the keys as cropColorKeys gives them. Child
 * drafts retain the garden's existing assignments and allocate unused indices for their additional crops. */
export function createCropColorMap(keys: readonly string[], inherited?: CropColorMap): Map<string, number> {
  const colors = new Map(inherited),
    used = new Set(colors.values());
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

export function gardenCropIdentities(beds: readonly Bed[]): CropColorIdentity[] {
  return beds.flatMap((bed) => {
    const crops: CropColorIdentity[] = [];
    for (const area of bed.areaPlan?.areas ?? []) {
      if (area.kind === 'rows') crops.push(...patternComponents(area.pattern).map((component) => component.crop));
      if (area.kind === 'broadcast')
        crops.push(
          ...(area.sowing.kind === 'crop'
            ? [area.sowing.crop]
            : area.sowing.mixture.components.map((component) => component.crop)),
        );
      for (const layer of area.mulch)
        if (layer.material.cropId)
          crops.push({ id: layer.material.cropId, cultivarId: layer.material.cultivarId ?? undefined });
    }
    return crops;
  });
}
