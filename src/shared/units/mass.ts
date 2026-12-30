/*
 * Weights: seed, product and harvest amounts are kept in grams, mulch and compost are worked out
 * in kilograms. Grams are written whole unless the caller allows decimals; under 10 kg a weight
 * in kilograms keeps a decimal, and under 1 kg two.
 */

export const GRAMS_PER_KG = 1000;

// From this weight up a decimal says nothing; under 1 kg two are worth reading.
const WHOLE_FROM_KG = 10;

/** The units a weight is typed in. */
export const massUnits = ['g', 'kg'] as const;

export type MassUnit = (typeof massUnits)[number];

export function formatGrams(grams: number, locale?: string, maximumFractionDigits = 0): string {
  return `${grams.toLocaleString(locale, { maximumFractionDigits })} g`;
}

export function formatKilograms(kilograms: number, locale: string): string {
  return `${kilograms.toLocaleString(locale, { maximumFractionDigits: kilogramDecimals(kilograms) })} kg`;
}

/** A weight kept in grams as it is weighed out: in grams under a kilogram, in kilograms with their decimals from there. */
export function formatMass(grams: number, locale: string): string {
  if (grams < GRAMS_PER_KG) return formatGrams(grams, locale);
  return `${(grams / GRAMS_PER_KG).toLocaleString(locale, { maximumFractionDigits: 2 })} kg`;
}

function kilogramDecimals(kilograms: number): number {
  if (kilograms >= WHOLE_FROM_KG) return 0;
  return kilograms < 1 ? 2 : 1;
}
