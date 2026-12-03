export function formatGrams(grams: number, locale?: string) {
  return `${grams.toLocaleString(locale, { maximumFractionDigits: 0 })} g`;
}
