/*
 * The season of a day, as in Italy, where every garden is: each starts on a fixed day, close to
 * its solstice or equinox.
 */

import { monthDayOf } from './days';

// The seasons with the month and day each starts on, last first: the list the set is defined by.
const starts = [
  { from: '12-21', season: 'winter' },
  { from: '09-23', season: 'autumn' },
  { from: '06-21', season: 'summer' },
  { from: '03-21', season: 'spring' },
] as const;

/** A season of the year. */
export type Season = (typeof starts)[number]['season'];

/** The season a day is in; before the first start of the year it is still winter. */
export const seasonOf = (day: string): Season => starts.find(({ from }) => monthDayOf(day) >= from)?.season ?? 'winter';
