/*
 * Lengths and sizes: kept in centimetres, and written in the reader's language in centimetres,
 * or in metres from 10 m up. Lengths written together share the unit of the longest, so a bed
 * is never "120 × 12 m".
 */

const CM_PER_METRE = 100;

// From this length up a length is written in metres.
const METRES_FROM_CM = 1000;

type Sides = { readonly widthCm: number; readonly lengthCm: number };

/** A length as a person reads it: "80 cm", "15 m". `longestCm` is the longest of the lengths shown beside it. */
export function formatLength(lengthCm: number, locale: string, longestCm = lengthCm): string {
  return longestCm < METRES_FROM_CM
    ? `${lengthNumber(lengthCm, locale)} cm`
    : `${lengthNumber(lengthCm / CM_PER_METRE, locale)} m`;
}

/** A width and a length as a person reads them: "80 × 120 cm", "15 × 30 m". */
export function formatSize({ widthCm, lengthCm }: Sides, locale: string): string {
  const metres = Math.max(widthCm, lengthCm) >= METRES_FROM_CM;
  const width = lengthNumber(metres ? widthCm / CM_PER_METRE : widthCm, locale);
  return `${width} × ${formatLength(lengthCm, locale, Math.max(widthCm, lengthCm))}`;
}

/** The two sides, each with its unit, for a sentence that names them apart: "1.2 m" and "12 m". */
export function formatSides({ widthCm, lengthCm }: Sides, locale: string): { width: string; length: string } {
  const longestCm = Math.max(widthCm, lengthCm);
  return { width: formatLength(widthCm, locale, longestCm), length: formatLength(lengthCm, locale, longestCm) };
}

const lengthNumber = (value: number, locale: string) => value.toLocaleString(locale, { maximumFractionDigits: 2 });
