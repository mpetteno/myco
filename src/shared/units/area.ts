// Geometry stays in centimetres; surface measurements display in square metres.
export function formatArea(areaCm2: number, locale?: string) {
  return `${(areaCm2 / 10000).toLocaleString(locale, { maximumFractionDigits: 0 })} m²`;
}
