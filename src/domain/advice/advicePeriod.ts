/*
 * The two stretches of the year crop ideas are asked for: spring to summer, February to June,
 * and autumn to winter, July to January of the next year. See docs/suggestions.md,
 * "The season asked about".
 */

import { MONTHS_PER_YEAR, firstDayOfMonth, monthNumberOf, yearOf } from '@/shared/units/days';

// The two stretches, each named by the season it starts in.
const adviceSeasons = ['spring', 'autumn'] as const;

/** The season a stretch of the year to plan starts in. */
export type AdviceSeason = (typeof adviceSeasons)[number];

/** A stretch of the year to plan, named by its season and the year it starts in. */
export type AdvicePeriod = { readonly season: AdviceSeason; readonly year: number };

const SPRING_FIRST_MONTH = 2;
const AUTUMN_FIRST_MONTH = 7;

// Each season runs from its first month to the one before the other begins.
const seasonMonths: Readonly<Record<AdviceSeason, readonly number[]>> = {
  spring: monthsBetween(SPRING_FIRST_MONTH, AUTUMN_FIRST_MONTH),
  autumn: monthsBetween(AUTUMN_FIRST_MONTH, SPRING_FIRST_MONTH),
};

// Up to this month what there is left to plan is the spring of the year.
const LAST_MONTH_FOR_SPRING = 3;

// Up to this one it is the autumn; after it, next year's spring.
const LAST_MONTH_FOR_AUTUMN = 8;

// The season going on and the ones after it that can be asked about.
const PERIODS_OFFERED = 4;

export const monthsOf = ({ season }: AdvicePeriod): readonly number[] => seasonMonths[season];

export const periodKey = ({ season, year }: AdvicePeriod): string => `${season}:${year}`;

/** The stretch a day falls in: January ends the autumn of the year before. */
export function periodOf(day: string): AdvicePeriod {
  const month = monthNumberOf(day);
  const year = Number(yearOf(day));
  const [first] = seasonMonths.spring;
  if (month < first) return { season: 'autumn', year: year - 1 };
  return { season: seasonMonths.spring.includes(month) ? 'spring' : 'autumn', year };
}

/** The stretch that is usually being planned on a day: the next one that can still be sown. */
export function comingPeriod(today: string): AdvicePeriod {
  const month = monthNumberOf(today);
  const year = Number(yearOf(today));
  if (month <= LAST_MONTH_FOR_SPRING) return { season: 'spring', year };
  if (month <= LAST_MONTH_FOR_AUTUMN) return { season: 'autumn', year };
  return { season: 'spring', year: year + 1 };
}

export function offeredPeriods(today: string): AdvicePeriod[] {
  const periods = [periodOf(today)];
  while (periods.length < PERIODS_OFFERED) periods.push(nextPeriod(periods[periods.length - 1]));
  return periods;
}

/** The day the advice for a stretch is worked out on: its first one, or today once it has begun. */
export function adviceDay({ season, year }: AdvicePeriod, today: string): string {
  const [month] = seasonMonths[season];
  const start = firstDayOfMonth(year, month);
  return start > today ? start : today;
}

// The months from `first` up to, not including, `next`, going round the year.
function monthsBetween(first: number, next: number): number[] {
  const count = (next - first + MONTHS_PER_YEAR) % MONTHS_PER_YEAR;
  return Array.from({ length: count }, (_, index) => ((first - 1 + index) % MONTHS_PER_YEAR) + 1);
}

function nextPeriod({ season, year }: AdvicePeriod): AdvicePeriod {
  return season === 'spring' ? { season: 'autumn', year } : { season: 'spring', year: year + 1 };
}
