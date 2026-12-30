/*
 * What a crop, or one of its cultivars, is grown with from the reference catalogue: its care
 * and its calendar entries, each a cultivar's own else its crop's, and the seedbed figures its
 * care gives. See docs/catalogues.md, "Crops, cultivars and reference guidance".
 */

import { DATABASE_INTEGER_MAX } from '@/domain/fieldLimits';
import { FULL_PERCENT } from '@/shared/units/percent';

import { seedbedGrowingDayKeys, seedbedSurvivalKey } from './referenceTables';
import type { CareValues, PlantCalendarEntry, PlantDepth, ReferenceTablesWithCrops } from './referenceTables';

// A crop whose guidance is asked, with its cultivar if any, by their ids in the catalogue.
type GuidedCrop = { readonly id: string; readonly cultivarId?: string };

/** Percent of seeds expected to give a seedling when the catalogue gives no figure. */
export const DEFAULT_SEEDBED_SURVIVAL = 80;

/** How long a seedling grows in the seedbed before it is transplanted, in days. */
export type GrowingDays = { readonly minDays: number; readonly maxDays: number };

/** The care a crop, or one of its cultivars, is grown with: each value the cultivar sets, else the crop's. */
export function effectiveGuidance(
  references: ReferenceTablesWithCrops,
  cropId: string,
  cultivarId?: string,
): CareValues {
  const crop = references.plant_guidance.find((row) => row.crop_id === cropId && !row.cultivar_id);
  const own = cultivarId ? references.plant_guidance.find((row) => row.cultivar_id === cultivarId) : undefined;
  return {
    sun_requirement: own?.sun_requirement ?? crop?.sun_requirement ?? null,
    tolerates_shade: own?.tolerates_shade ?? crop?.tolerates_shade ?? null,
    rotation_years: own?.rotation_years ?? crop?.rotation_years ?? null,
    organic_feed_level: own?.organic_feed_level ?? crop?.organic_feed_level ?? null,
    feed_in_planting_hole: own?.feed_in_planting_hole ?? crop?.feed_in_planting_hole ?? null,
    reduce_water_before_harvest: own?.reduce_water_before_harvest ?? crop?.reduce_water_before_harvest ?? null,
    stop_water_before_harvest: own?.stop_water_before_harvest ?? crop?.stop_water_before_harvest ?? null,
    watering_notes: own?.watering_notes ?? crop?.watering_notes ?? null,
    seedbed_transplant_min_days: own?.seedbed_transplant_min_days ?? crop?.seedbed_transplant_min_days ?? null,
    seedbed_transplant_max_days: own?.seedbed_transplant_max_days ?? crop?.seedbed_transplant_max_days ?? null,
    seedbed_survival_percent: own?.seedbed_survival_percent ?? crop?.seedbed_survival_percent ?? null,
    preparation_category_id: own?.preparation_category_id ?? crop?.preparation_category_id ?? null,
    base_compost_kg: own?.base_compost_kg ?? crop?.base_compost_kg ?? null,
    base_manure_kg: own?.base_manure_kg ?? crop?.base_manure_kg ?? null,
    base_pellets_g: own?.base_pellets_g ?? crop?.base_pellets_g ?? null,
    succession_days: own?.succession_days ?? crop?.succession_days ?? null,
    succession_turns: own?.succession_turns ?? crop?.succession_turns ?? null,
  };
}

export function validSeedbedSurvival(values: Record<string, string>): boolean {
  const value = values[seedbedSurvivalKey]?.trim();
  return !value || validSurvivalPercent(Number(value));
}

export function seedbedSurvivalPercent(
  references: ReferenceTablesWithCrops | null,
  cropId: string,
  cultivarId?: string,
): number {
  const value = references && effectiveGuidance(references, cropId, cultivarId)[seedbedSurvivalKey];
  return value && validSurvivalPercent(value) ? value : DEFAULT_SEEDBED_SURVIVAL;
}

export function validSeedbedGrowingDays(values: Record<string, string>): boolean {
  const [min, max] = seedbedGrowingDayKeys.map((key) => values[key]?.trim() ?? '');
  return (!min && !max) || !!growingDaysRange(Number(min), Number(max));
}

export function seedbedGrowingDays(
  references: ReferenceTablesWithCrops,
  cropId: string,
  cultivarId?: string,
): GrowingDays | undefined {
  const guidance = effectiveGuidance(references, cropId, cultivarId);
  return growingDaysRange(guidance[seedbedGrowingDayKeys[0]], guidance[seedbedGrowingDayKeys[1]]);
}

/** The days between two turns of crops planted together: the longest of theirs, null when the catalogue has none. */
export const successionDays = (references: ReferenceTablesWithCrops, crops: readonly GuidedCrop[]): number | null =>
  highestCare(references, crops, 'succession_days');

/** The turns that crops planted together start with: the most of theirs, null when the catalogue has none. */
export const successionTurns = (references: ReferenceTablesWithCrops, crops: readonly GuidedCrop[]): number | null =>
  highestCare(references, crops, 'succession_turns');

/** A crop's planting depths: a cultivar's own depth replaces its crop's for the same planting method. */
export function effectiveDepths(
  references: ReferenceTablesWithCrops,
  cropId: string,
  cultivarId?: string,
): PlantDepth[] {
  const depths = references.plant_depths.filter(
    (depth) => depth.crop_id === cropId && (!depth.cultivar_id || depth.cultivar_id === cultivarId),
  );
  return depths.filter(
    (depth) =>
      depth.cultivar_id ||
      !depths.some((other) => other.cultivar_id && other.planting_method === depth.planting_method),
  );
}

/** A cultivar's entry replaces its crop's for the same activity and method; the crop's other entries still apply. */
export function effectiveCalendar(
  references: ReferenceTablesWithCrops,
  cropId: string,
  profileId: string,
  cultivarId?: string,
): PlantCalendarEntry[] {
  const rows = references.plant_calendar_entries.filter(
    (row) => row.calendar_profile_id === profileId && row.crop_id === cropId,
  );
  const overrides = rows.filter((row) => cultivarId && row.cultivar_id === cultivarId);
  return [
    ...rows.filter(
      (row) =>
        !row.cultivar_id &&
        !overrides.some((other) => other.activity === row.activity && other.planting_method === row.planting_method),
    ),
    ...overrides,
  ];
}

function validSurvivalPercent(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= FULL_PERCENT;
}

function growingDaysRange(minDays: number | null, maxDays: number | null): GrowingDays | undefined {
  if (
    minDays === null ||
    maxDays === null ||
    !Number.isInteger(minDays) ||
    !Number.isInteger(maxDays) ||
    minDays < 1 ||
    maxDays < minDays ||
    maxDays > DATABASE_INTEGER_MAX
  )
    return undefined;
  return { minDays, maxDays };
}

function highestCare(
  references: ReferenceTablesWithCrops,
  crops: readonly GuidedCrop[],
  key: 'succession_days' | 'succession_turns',
): number | null {
  const values = crops.flatMap(({ id, cultivarId }) => effectiveGuidance(references, id, cultivarId)[key] ?? []);
  return values.length ? Math.max(...values) : null;
}
