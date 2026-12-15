/*
 * The days a month grid shows: six whole weeks from the Monday on or before the 1st, so days of
 * the neighbouring months fill the ends. Each date is midnight UTC.
 */

import { parseDay } from '@/domain/records/gardenHistory';

import { DAYS_PER_WEEK } from './days';

// A month is drawn as whole weeks from Monday, always this many, so the grid keeps its height.
const WEEKS_SHOWN = 6;

export function monthGridDates(month: string): Date[] {
  const first = parseDay(`${month}-01`);
  if (!first) throw new RangeError(`Not a month: ${month}`);
  const start = new Date(first);
  start.setUTCDate(1 - ((first.getUTCDay() + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK));
  return Array.from({ length: WEEKS_SHOWN * DAYS_PER_WEEK }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    return date;
  });
}
