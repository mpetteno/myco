/*
 * The entries a plant detail page links to: every family, the crops of a family and the
 * cultivars of a crop, as the targets the detail page opens.
 */

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import type { PlantDetailTarget } from '@/features/catalogue/plants/types/plantDetail';

/** The catalogue table that names each kind of detail target. */
export const targetTable = {
  family: 'plant_families',
  crop: 'crops',
  cultivar: 'plant_cultivars',
} as const satisfies Record<PlantDetailTarget['kind'], string>;

export function familyTargets(data: PlantCatalogue): PlantDetailTarget[] {
  return data.families.map(({ id, name, version }) => ({ kind: 'family', id, name, version }));
}

export function cropTargets(data: PlantCatalogue, familyId: string): PlantDetailTarget[] {
  return data.crops
    .filter((crop) => crop.familyId === familyId)
    .map(({ id, name, version }) => ({ kind: 'crop', id, name, version }));
}

/** The entries one level below a target: a family's crops, a crop's cultivars, nothing under a cultivar. */
export function childTargets(data: PlantCatalogue, target: PlantDetailTarget): PlantDetailTarget[] {
  if (target.kind === 'family') return cropTargets(data, target.id);
  if (target.kind === 'crop') return cultivarTargets(data, target.id);
  return [];
}

function cultivarTargets(data: PlantCatalogue, cropId: string): PlantDetailTarget[] {
  return (data.cultivars ?? [])
    .filter((cultivar) => cultivar.cropId === cropId)
    .map(({ id, name, version }) => ({ kind: 'cultivar', id, cropId, name, version }));
}
