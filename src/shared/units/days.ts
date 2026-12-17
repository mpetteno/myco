/*
 * Calendar days as the app keeps them: 'YYYY-MM-DD' text, which sorts in date
 * order. A month is 'YYYY-MM'. Every helper that reads, makes or moves a day is
 * here, so the domain, the screens and the shared clock read one module.
 */

const YEAR_TEXT_LENGTH = 4;
const MONTH_TEXT_LENGTH = 7;
const DAY_TEXT_LENGTH = 10;
const MONTH_NUMBER_START = 5;
const SUNDAY = 0;
const SATURDAY = 6;

/** The last year a day can name. */
export const MAX_YEAR = 9999;

/** The last day there is; it stands for "no end". */
export const LAST_DAY = '9999-12-31';

/** The last month there is. */
export const LAST_MONTH = '9999-12';
export const MONTHS_PER_YEAR = 12;
export const DAYS_PER_WEEK = 7;
export const MILLIS_PER_DAY = 86_400_000;

/** The UTC day of a date. */
export const isoDay = (date: Date): string => date.toISOString().slice(0, DAY_TEXT_LENGTH);

/** The UTC month of a date. */
export const isoMonth = (date: Date): string => date.toISOString().slice(0, MONTH_TEXT_LENGTH);

/** The day part of a timestamp such as '2026-05-01T08:00'. */
export const dayOf = (timestamp: string): string => timestamp.slice(0, DAY_TEXT_LENGTH);

/** The month a day falls in, as 'YYYY-MM'. */
export const monthOf = (day: string): string => day.slice(0, MONTH_TEXT_LENGTH);

/** The month of a day as a number from 1 to 12. */
export const monthNumberOf = (day: string): number => Number(day.slice(MONTH_NUMBER_START, MONTH_TEXT_LENGTH));

/** A year written with four digits. */
export const yearText = (year: number): string => String(year).padStart(YEAR_TEXT_LENGTH, '0');

/** The same day and month a number of years later. */
export const shiftYears = (day: string, years: number): string =>
  `${yearText(Number(day.slice(0, YEAR_TEXT_LENGTH)) + years)}${day.slice(YEAR_TEXT_LENGTH)}`;

/** Today, or the given moment, as a day in the device's time zone. */
export function dayKey(date = new Date()): string {
  return `${yearText(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Midnight UTC of a real 'YYYY-MM-DD' day from year 1 on; null for anything else. */
export function parseDay(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '0001-01-01') return null;
  const [year, month, day] = value.split('-').map(Number),
    date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(0, 0, 0, 0);
  return isoDay(date) === value ? date : null;
}

/** The day `delta` days after `day` (before it when negative); null when either is not a day the app keeps. */
export function shiftDay(day: string, delta: number): string | null {
  const date = parseDay(day);
  if (!date) return null;
  date.setUTCDate(date.getUTCDate() + delta);
  const value = isoDay(date);
  return parseDay(value) ? value : null;
}

/** The same day number in another month, or that month's last day when it is shorter. */
export function dayInMonth(day: string, month: string): string | null {
  const first = parseDay(`${month}-01`),
    previous = parseDay(day);
  if (!first || !previous) return null;
  const last = new Date(first);
  last.setUTCMonth(last.getUTCMonth() + 1);
  last.setUTCDate(0);
  const date = Math.min(previous.getUTCDate(), last.getUTCDate());
  first.setUTCDate(date);
  return isoDay(first);
}

/** The first instant after `day` in the browser's time zone, as ISO text. */
export function endOfInspectionDay(day: string): string {
  const parsed = parseDay(day);
  if (!parsed) throw new RangeError('Invalid inspection date.');
  const next = new Date(0);
  next.setFullYear(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate() + 1);
  next.setHours(0, 0, 0, 0);
  return next.toISOString();
}

/** Whether a date falls on a Saturday or a Sunday, in UTC. */
export const isWeekend = (date: Date): boolean => date.getUTCDay() === SUNDAY || date.getUTCDay() === SATURDAY;
