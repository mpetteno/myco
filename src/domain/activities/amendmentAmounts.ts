/*
 * The amount of a material for a piece of ground, as it can be weighed in a garden: rounded by
 * its size, and nothing when it is too little to say anything on a bed.
 */

import { CM2_PER_M2 } from '@/shared/units/area';
import { GRAMS_PER_KG } from '@/shared/units/mass';

// A smaller amount says nothing on a bed.
const SMALLEST_GRAMS = 10;

// From here on a weight is rounded to the half kilogram.
const HEAVY_GRAMS = 10_000;

// What an amount is rounded to, by its size: a spade does not weigh grams.
const roundingSteps = [
  { below: GRAMS_PER_KG, step: 10 },
  { below: HEAVY_GRAMS, step: 100 },
  { below: Infinity, step: 500 },
] as const;

/** An amount in grams, rounded by its size; 0 when it is too little. */
export function roundedGrams(grams: number): number {
  const step = roundingSteps.find(({ below }) => grams < below)?.step ?? 1;
  const rounded = Math.round(grams / step) * step;
  return rounded < SMALLEST_GRAMS ? 0 : rounded;
}

/** What a dose in grams per square metre comes to on a ground of `groundCm2`, rounded. */
export const doseOnGround = (gramsPerM2: number, groundCm2: number): number =>
  roundedGrams((gramsPerM2 * groundCm2) / CM2_PER_M2);
