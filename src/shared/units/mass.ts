export function formatGrams(grams: number, locale?: string, maximumFractionDigits = 0) {
  return `${grams.toLocaleString(locale, { maximumFractionDigits })} g`;
}
