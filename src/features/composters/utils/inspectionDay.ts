/*
 * The end of the day a composter is inspected on: fill readings are read up to it.
 */

import { parseDay } from '@/domain/records/gardenHistory';

/** The first instant after `day` in the browser's time zone, as ISO text. */
export function endOfInspectionDay(day: string): string {
  const parsed = parseDay(day);
  if (!parsed) throw new RangeError('Invalid inspection date.');
  const next = new Date(0);
  next.setFullYear(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate() + 1);
  next.setHours(0, 0, 0, 0);
  return next.toISOString();
}
