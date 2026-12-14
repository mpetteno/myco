/*
 * Weights in grams, as seed, product and harvest amounts are kept. A weight is written in whole
 * grams unless the caller allows decimals.
 */

export const GRAMS_PER_KG = 1000;

export function formatGrams(grams: number, locale?: string, maximumFractionDigits = 0): string {
  return `${grams.toLocaleString(locale, { maximumFractionDigits })} g`;
}
