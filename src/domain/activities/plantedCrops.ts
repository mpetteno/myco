/*
 * What a planting puts in the ground: the crop choices of each area that a sowing sows or a
 * transplant sets. Care that counts its days from planting starts from the day such work was done.
 * See docs/activities.md, "Care after planting".
 */

import { areaKey } from '@/domain/layout/areaPlan';

import type { ActivityChange, ChangeFacet } from './activityProposals';
import { placedKeys } from './placedKeys';

/** A crop choice, the crop with its cultivar if any, put in an area of a bed. */
export type PlantedCrop = { readonly bedId: string; readonly areaId: string; readonly cropKey: string };

// The changes that plant one crop of their area, which they name.
const oneCropFacets: readonly ChangeFacet[] = ['transplant-positions', 'crop-sowing'];

/** One text for a crop choice in an area of a bed, to look a planting up by: the same for the same choice and place. */
export const plantedCropKey = ({ bedId, areaId, cropKey }: PlantedCrop): string =>
  JSON.stringify([areaKey({ bedId, areaId }), cropKey]);

/** The crop choices that the changes of a planting or a transplant put in each area. */
export function plantedCrops(changes: readonly ActivityChange[]): PlantedCrop[] {
  return changes.flatMap((change) => {
    const { bed, area } = change;
    return bed && area ? cropKeys(change).map((cropKey) => ({ bedId: bed, areaId: area, cropKey })) : [];
  });
}

// The crops a change plants: all those of an area sown whole, or the one it names.
function cropKeys({ facet, after, cropKey }: ActivityChange): string[] {
  if (facet === 'crop') return placedKeys(after, 'crop');
  return oneCropFacets.includes(facet) && cropKey ? [cropKey] : [];
}
