/*
 * Surfaces: computed in cm², shown in m². From 1 m² up a surface is written as a whole number,
 * below that with two significant digits, and never rounded up to 1 m². The ground an amount is
 * worked out from keeps one decimal from 1 m² up, so the amount can be checked against it.
 */

export const CM2_PER_M2 = 10_000;

/** Geometry stays in centimetres; surface measurements display in square metres. */
export function formatArea(areaCm2: number, locale?: string): string {
  return formatSquareMetres(areaCm2 / CM2_PER_M2, locale);
}

export function formatSquareMetres(areaM2: number, locale?: string): string {
  const magnitude = Math.abs(areaM2);
  // Keep the original precision when two significant digits would round up to 1 m².
  const precision =
    magnitude > 0 && magnitude < 1
      ? { maximumSignificantDigits: magnitude < 0.995 ? 2 : 17 }
      : { maximumFractionDigits: 0 };
  return `${areaM2.toLocaleString(locale, precision)} m²`;
}

/** The surface an amount is worked out from, as the ground a material is spread on: with one decimal from 1 m² up. */
export function formatDosedArea(areaCm2: number, locale?: string): string {
  const areaM2 = areaCm2 / CM2_PER_M2;
  return areaM2 < 1
    ? formatSquareMetres(areaM2, locale)
    : `${areaM2.toLocaleString(locale, { maximumFractionDigits: 1 })} m²`;
}
