/*
 * What an empty detail of a crop or a cultivar takes: a cultivar its crop's value, and a distance
 * neither has their family's. See docs/catalogues.md, "Crops, cultivars and reference guidance".
 */

import type { EditedCrop } from '@/features/catalogue/plants/types/cropEditorView';

// Details a cultivar takes from its crop when left empty.
const inheritableDetails = [
  'plant_spacing_cm',
  'row_spacing_cm',
  'border_distance_cm',
  'living_mulch_enabled',
  'moon_preference',
  'formats',
];

/** What the detail `key` takes when it is left empty, if anything. */
export function inheritedDetail(
  { cultivarId, crop, family }: Pick<EditedCrop, 'cultivarId' | 'crop' | 'family'>,
  key: string,
): unknown {
  const ofFamily = key.endsWith('_spacing_cm') ? family?.[key] : undefined;
  if (!cultivarId) return ofFamily;
  return inheritableDetails.includes(key) ? (crop[key] ?? ofFamily) : undefined;
}
