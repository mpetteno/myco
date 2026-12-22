/*
 * Weights in grams, as seed, product and harvest amounts are kept. A weight is written in whole
 * grams unless the caller allows decimals.
 */

export const GRAMS_PER_KG = 1000;

/** The units a weight is typed in. */
export const massUnits = ['g', 'kg'] as const;

export type MassUnit = (typeof massUnits)[number];

export function formatGrams(grams: number, locale?: string, maximumFractionDigits = 0): string {
  return `${grams.toLocaleString(locale, { maximumFractionDigits })} g`;
}
