/*
 * When a care rule next asks for its care, for one crop in one area: worked out from the rule's
 * timing, the day the crop was planted there, the last day the care was dealt with, and today.
 *
 * A rule counts its days from the planting day, or follows its season, or both. One that repeats
 * comes back its number of days after the last time, never before its first day. One that does
 * not is asked once: by days, for two weeks from its day; by season alone, once each season, for
 * as long as the season lasts. A rule without any timing is advice, and one for the planting day
 * itself is part of the planting work: neither is asked for here. Nor is a mulch rule, which is no
 * care to do but layers to lay: its days are worked out in mulchAdvice.ts, with the seasons here.
 *
 * A care done in two steps names the second, such as taking off what was laid. It comes its days
 * after the first, or as the season ends, once the first is done: after a care of the planting day,
 * counted from the planting, and asked for two weeks like any care asked once; after a care done by
 * an activity, asked until it is done or skipped.
 * See docs/activities.md, "Care after planting".
 */

import type { CareRule } from '@/domain/catalogue/referenceTables';
import { MONTHS_PER_YEAR, addDaysOrLast, firstDayOfMonth, monthNumberOf, yearOf } from '@/shared/units/days';

/** The timing of a care rule, with its kind when that is known: a mulch rule is timed apart. */
export type CareTimingOf = Pick<CareRule, 'start_days' | 'repeat_days' | 'end_days' | 'start_month' | 'end_month'> &
  Partial<Pick<CareRule, 'kind'>>;

/** What is known of one crop in one area when a rule is asked about it. */
export type CareHistory = {
  readonly today: string;
  /** The day the crop was last planted there; none when no planting says. */
  readonly planted?: string;
  /** The last day the care was done or skipped there since then; a skipped day may be to come. */
  readonly handled?: string;
};

// The months a rule is asked in, from 1 to 12; a season that ends before it starts wraps over the new year.
type Season = { readonly start: number; readonly end: number };

// How long a care asked once, by its days, stays proposed after its day.
const ONE_OFF_GRACE_DAYS = 14;

/** Whether a rule names no day and no season: it is advice to read. */
export const isCareAdvice = (rule: CareTimingOf): boolean =>
  rule.kind !== 'mulch' && rule.start_days === null && rule.repeat_days === null && !seasonOf(rule);

/** Whether a rule is done once, on the planting day: it is part of the planting work. */
export const isPlantingDayCare = (rule: CareTimingOf): boolean =>
  rule.kind !== 'mulch' && rule.start_days === 0 && rule.repeat_days === null;

/** Whether `day` is in the months a rule is asked in: any day, for a rule without a season. */
export function isCareSeason(rule: CareTimingOf, day: string): boolean {
  const season = seasonOf(rule);
  return !season || inSeason(day, season);
}

/**
 * The day the care is next asked for: today or before when it is due, later when it is to come.
 * Nothing when it is not asked: advice, care of the planting day, a rule by days without a
 * planting day, care already done, or one whose time is over.
 */
export function nextCareDay(rule: CareTimingOf, history: CareHistory): string | undefined {
  const { today, planted } = history;
  const season = seasonOf(rule);
  if (rule.kind === 'mulch' || isCareAdvice(rule) || isPlantingDayCare(rule)) return undefined;
  const first = firstDay(rule, season, history);
  if (!first) return undefined;
  // The last day the rule asks for anything.
  const last = planted && rule.end_days !== null ? addDaysOrLast(planted, rule.end_days) : undefined;
  if (last && today > last) return undefined;
  const day =
    rule.repeat_days === null ? onceDay(first, rule, history) : repeatedDay(first, rule.repeat_days, history, season);
  return day && (!last || day <= last) ? day : undefined;
}

/**
 * The day a care that repeats comes again once it was done on `day`: its interval later, in its
 * season. Nothing for a care asked once.
 */
export function careDayAfter(rule: CareTimingOf, day: string): string | undefined {
  if (rule.repeat_days === null) return undefined;
  const season = seasonOf(rule);
  const next = addDaysOrLast(day, rule.repeat_days);
  return season ? fromSeason(next, season) : next;
}

/**
 * The day the second step of a care comes, its first done on `first`: its days later, or else on
 * the last day of the season `first` is in or comes before.
 */
export function careThenDay(rule: CareTimingOf & Pick<CareRule, 'then_days'>, first: string): string {
  if (rule.then_days !== null) return addDaysOrLast(first, rule.then_days);
  return careSeasonEnd(rule, careSeasonDay(rule, first)) ?? first;
}

/**
 * The day the second step of a care of the planting day is asked: counted from the planting, and
 * for two weeks after. Nothing without a planting day in the rule's season, or once that step was
 * done or skipped since.
 */
export function plantingDayThenDay(
  rule: CareTimingOf & Pick<CareRule, 'then_days'>,
  { today, planted, handled }: CareHistory,
): string | undefined {
  if (!planted || handled || !isCareSeason(rule, planted)) return undefined;
  const day = careThenDay(rule, planted);
  return today > addDaysOrLast(day, ONE_OFF_GRACE_DAYS) ? undefined : day;
}

/** The first day on or after `day` that is in the months of a rule: `day` itself for a rule without a season. */
export function careSeasonDay(rule: CareTimingOf, day: string): string {
  const season = seasonOf(rule);
  return season ? fromSeason(day, season) : day;
}

/** The first day of the season of a rule that `day` is in, or of the next one; nothing for a rule without a season. */
export function careSeasonStart(rule: CareTimingOf, day: string): string | undefined {
  const season = seasonOf(rule);
  return season && seasonStart(day, season);
}

/** The last day of the season of a rule that `day` is in; nothing for a rule without a season, or a day outside it. */
export function careSeasonEnd(rule: CareTimingOf, day: string): string | undefined {
  const season = seasonOf(rule);
  if (!season || !inSeason(day, season)) return undefined;
  const year = Number(yearOf(day));
  // A season that wraps ends next year for a day of its months before the new year.
  const ends = season.start <= season.end || monthNumberOf(day) <= season.end ? year : year + 1;
  const after = season.end === MONTHS_PER_YEAR ? firstDayOfMonth(ends + 1, 1) : firstDayOfMonth(ends, season.end + 1);
  return addDaysOrLast(after, -1);
}

// The first day the rule asks for its care: by its days from planting, else from the start of
// its season or from the planting day when that comes later, else one interval after planting.
function firstDay(rule: CareTimingOf, season: Season | undefined, { today, planted }: CareHistory): string | undefined {
  if (rule.start_days !== null) return planted && addDaysOrLast(planted, rule.start_days);
  if (season) {
    const start = seasonStart(today, season);
    return planted && planted > start ? fromSeason(planted, season) : start;
  }
  return planted && rule.repeat_days !== null ? addDaysOrLast(planted, rule.repeat_days) : undefined;
}

// The day of a care asked once. By days: its day, while in its season and for two weeks after.
// By season alone: the season's first day, until it is dealt with for that season.
function onceDay(first: string, rule: CareTimingOf, { today, handled }: CareHistory): string | undefined {
  const season = seasonOf(rule);
  if (rule.start_days === null)
    return handled && handled >= addDaysOrLast(first, -ONE_OFF_GRACE_DAYS) ? undefined : first;
  if (handled || (season && !inSeason(first, season))) return undefined;
  return today > addDaysOrLast(first, ONE_OFF_GRACE_DAYS) ? undefined : first;
}

// The next day of a care that repeats: its interval after the last time, not before its first day, in its season.
function repeatedDay(first: string, repeat: number, { handled }: CareHistory, season: Season | undefined): string {
  const after = handled && addDaysOrLast(handled, repeat);
  const next = after && after > first ? after : first;
  return season ? fromSeason(next, season) : next;
}

function seasonOf({ start_month: start, end_month: end }: CareTimingOf): Season | undefined {
  return start !== null && end !== null ? { start, end } : undefined;
}

function inSeason(day: string, { start, end }: Season): boolean {
  const month = monthNumberOf(day);
  return start <= end ? month >= start && month <= end : month >= start || month <= end;
}

// The first day on or after `day` that is in season.
function fromSeason(day: string, season: Season): string {
  if (inSeason(day, season)) return day;
  const year = Number(yearOf(day));
  return firstDayOfMonth(monthNumberOf(day) < season.start ? year : year + 1, season.start);
}

// The first day of the season `day` is in, or of the next one.
function seasonStart(day: string, season: Season): string {
  if (!inSeason(day, season)) return fromSeason(day, season);
  const year = Number(yearOf(day));
  // A season that wraps began last year for a day of its months after the new year.
  const began = season.start <= season.end || monthNumberOf(day) >= season.start ? year : year - 1;
  return firstDayOfMonth(began, season.start);
}
