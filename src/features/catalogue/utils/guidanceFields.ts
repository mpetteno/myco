/*
 * The guidance fields a gardener reads, in two sets: what a crop asks for while it stands in the
 * ground, and what is read before planting it. See docs/suggestions.md, "Care and reliability".
 */

import { seedbedGrowingDayKeys } from '@/domain/catalogue/referenceTables';
import type { CareValues } from '@/domain/catalogue/referenceTables';

/** What a crop asks for while it grows: sun, water and feed. */
export const growingGuidance: readonly (keyof CareValues)[] = [
  'sun_requirement',
  'tolerates_shade',
  'reduce_water_before_harvest',
  'stop_water_before_harvest',
  'watering_notes',
  'organic_feed_level',
];

/** What planting a crop takes: its days in the seedbed, its turns, the wait for its family and its base dressing. */
export const plantingGuidance: readonly (keyof CareValues)[] = [
  ...seedbedGrowingDayKeys,
  'succession_days',
  'succession_turns',
  'rotation_years',
  'base_compost_kg',
  'base_manure_kg',
  'base_pellets_g',
  'feed_in_planting_hole',
];

/** Whether the guidance says anything for one of the keys. */
export function hasGuidance(guidance: CareValues, keys: readonly (keyof CareValues)[]): boolean {
  return keys.some((key) => hasValue(guidance[key]));
}

// A blank text says nothing.
function hasValue(value: unknown): boolean {
  return typeof value === 'string' ? value.trim().length > 0 : value != null;
}
