export const CM2_PER_M2 = 10_000;

// Geometry stays in centimetres; surface measurements display in square metres.
export function formatArea(areaCm2: number, locale?: string): string {
  return formatSquareMetres(areaCm2 / CM2_PER_M2, locale);
}

export function formatSquareMetres(area: number, locale?: string): string {
  const magnitude = Math.abs(area);
  // Keep the original precision when two significant digits would round up to 1 m².
  const precision =
    magnitude > 0 && magnitude < 1
      ? { maximumSignificantDigits: magnitude < 0.995 ? 2 : 17 }
      : { maximumFractionDigits: 0 };
  return `${area.toLocaleString(locale, precision)} m²`;
}
