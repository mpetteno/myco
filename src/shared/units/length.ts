/*
 * Lengths and sizes: kept in centimetres, and written in the reader's language in centimetres,
 * or in metres from 10 m up. Lengths written together share the unit of the longest, so a bed
 * is never "120 × 12 m". The sides of a garden are typed in either unit.
 */

const CM_PER_METRE = 100;

// From this length up a length is written in metres.
const METRES_FROM_CM = 1000;

/** The units a length can be typed in. */
export const lengthUnits = ['m', 'cm'] as const;

export type LengthUnit = (typeof lengthUnits)[number];

// Beyond a hundredth of a millimetre a typed length is only what the multiplication left over.
const TYPED_DECIMALS = 3;

type Sides = { readonly widthCm: number; readonly lengthCm: number };

/** A length as a person reads it: "80 cm", "15 m". `longestCm` is the longest of the lengths shown beside it. */
export function formatLength(lengthCm: number, locale: string, longestCm = lengthCm): string {
  return formatLengthIn(readingUnit(longestCm), lengthCm, locale);
}

/** The smallest and the largest of some lengths, in one unit: "30–35 cm". */
export function formatLengthRange(fromCm: number, toCm: number, locale: string): string {
  const from = readingUnit(toCm) === 'm' ? fromCm / CM_PER_METRE : fromCm;
  return `${lengthNumber(from, locale)}–${formatLength(toCm, locale)}`;
}

/** A length in the unit given: "85 cm", "3.25 m". */
export function formatLengthIn(unit: LengthUnit, lengthCm: number, locale: string): string {
  return `${lengthNumber(unit === 'm' ? lengthCm / CM_PER_METRE : lengthCm, locale)} ${unit}`;
}

/** The unit a length is read in: centimetres, or metres from 10 m up. */
export function readingUnit(lengthCm: number): LengthUnit {
  return lengthCm < METRES_FROM_CM ? 'cm' : 'm';
}

/** What was typed in `unit`, as if typed in centimetres. Text that is no number stays as it is. */
export function typedAsCm(typed: string, unit: LengthUnit): string {
  return unit === 'cm' ? typed : converted(typed, (metres) => metres * CM_PER_METRE);
}

/** A length typed in centimetres, as if typed in `unit`. Text that is no number stays as it is. */
export function cmAsTyped(typedCm: string, unit: LengthUnit): string {
  return unit === 'cm' ? typedCm : converted(typedCm, (cm) => cm / CM_PER_METRE);
}

/** A width and a length as a person reads them: "80 × 120 cm", "15 × 30 m". */
export function formatSize({ widthCm, lengthCm }: Sides, locale: string): string {
  const metres = readingUnit(Math.max(widthCm, lengthCm)) === 'm';
  const width = lengthNumber(metres ? widthCm / CM_PER_METRE : widthCm, locale);
  return `${width} × ${formatLength(lengthCm, locale, Math.max(widthCm, lengthCm))}`;
}

/** The two sides, each with its unit, for a sentence that names them apart: "1.2 m" and "12 m". */
export function formatSides({ widthCm, lengthCm }: Sides, locale: string): { width: string; length: string } {
  const longestCm = Math.max(widthCm, lengthCm);
  return { width: formatLength(widthCm, locale, longestCm), length: formatLength(lengthCm, locale, longestCm) };
}

function converted(typed: string, convert: (length: number) => number): string {
  const length = Number(typed);
  if (!typed.trim() || !Number.isFinite(length)) return typed;
  return String(Number(convert(length).toFixed(TYPED_DECIMALS)));
}

const lengthNumber = (value: number, locale: string) => value.toLocaleString(locale, { maximumFractionDigits: 2 });
