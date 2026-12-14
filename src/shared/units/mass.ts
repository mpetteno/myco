export const GRAMS_PER_KG = 1000;

export function formatGrams(grams: number, locale?: string, maximumFractionDigits = 0): string {
  return `${grams.toLocaleString(locale, { maximumFractionDigits })} g`;
}
