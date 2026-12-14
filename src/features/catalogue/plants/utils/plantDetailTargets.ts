/*
 * The entries a plant detail page links to: every family, the crops of a family and the
 * cultivars of a crop, as the targets the detail page opens.
 */

import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { PlantDetailTarget } from '@/features/catalogue/plants/types/plantDetail';

/** The catalogue table that names each kind of detail target. */
export const targetTable = {
  family: 'plant_families',
  crop: 'plant_types',
  cultivar: 'plant_cultivars',
} as const satisfies Record<PlantDetailTarget['kind'], string>;

export function familyTargets(data: Catalogue): PlantDetailTarget[] {
  return data.families.map(({ id, name, version }) => ({ kind: 'family', id, name, version }));
}

export function cropTargets(data: Catalogue, familyId: string): PlantDetailTarget[] {
  return data.plants
    .filter((crop) => crop.familyId === familyId)
    .map(({ id, name, version }) => ({ kind: 'crop', id, name, version }));
}

/** The entries one level below a target: a family's crops, a crop's cultivars, nothing under a cultivar. */
export function childTargets(data: Catalogue, target: PlantDetailTarget): PlantDetailTarget[] {
  if (target.kind === 'family') return cropTargets(data, target.id);
  if (target.kind === 'crop') return cultivarTargets(data, target.id);
  return [];
}

function cultivarTargets(data: Catalogue, cropId: string): PlantDetailTarget[] {
  return (data.cultivars ?? [])
    .filter((cultivar) => cultivar.plantTypeId === cropId)
    .map(({ id, name, version }) => ({ kind: 'cultivar', id, cropId, name, version }));
}
