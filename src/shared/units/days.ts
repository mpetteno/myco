/*
 * Calendar days as the app keeps them: 'YYYY-MM-DD' text, which sorts in date
 * order. A month is 'YYYY-MM'. Every helper that reads, makes or moves a day is
 * here, so the domain, the screens and the shared clock read one module.
 */

const YEAR_TEXT_LENGTH = 4;
const MONTH_TEXT_LENGTH = 7;
const DAY_TEXT_LENGTH = 10;
const MONTH_NUMBER_START = 5;
const TWO_DIGITS = 2;
const SUNDAY = 0;
const SATURDAY = 6;

/** The first day there is: no day the app keeps is before it. */
export const FIRST_DAY = '0001-01-01';

/** The first month there is. */
export const FIRST_MONTH = '0001-01';

/** The last year a day can name. */
export const MAX_YEAR = 9999;

/** The last day there is; it stands for "no end". */
export const LAST_DAY = '9999-12-31';

/** The last month there is. */
export const LAST_MONTH = '9999-12';
export const MONTHS_PER_YEAR = 12;
export const DAYS_PER_WEEK = 7;
export const MILLIS_PER_DAY = 86_400_000;

// One formatter for each language and style: making one is slow, and lists write many days.
const dayFormats = new Map<string, Intl.DateTimeFormat>();
const monthFormats = new Map<string, Intl.DateTimeFormat>();

const dayStyles = ['medium', 'long'] as const;

/** How a day is written for a person: with a short month ("5 Mar 2026") or the whole one ("5 March 2026"). */
export type DayStyle = (typeof dayStyles)[number];

const monthStyles = ['short', 'long'] as const;

/** How a month is written for a person: short where space is narrow ("Mar 2026"), else whole ("March 2026"). */
export type MonthStyle = (typeof monthStyles)[number];

/** The UTC day of a date. */
export const utcDay = (date: Date): string => date.toISOString().slice(0, DAY_TEXT_LENGTH);

/** The UTC month of a date. */
export const utcMonth = (date: Date): string => date.toISOString().slice(0, MONTH_TEXT_LENGTH);

/** The day part of a timestamp such as '2026-05-01T08:00'. */
export const dayOf = (timestamp: string): string => timestamp.slice(0, DAY_TEXT_LENGTH);

/** The month a day falls in, as 'YYYY-MM'. */
export const monthOf = (day: string): string => day.slice(0, MONTH_TEXT_LENGTH);

/** The month and day of a day, as 'MM-DD', which sorts in date order within a year. */
export const monthDayOf = (day: string): string => day.slice(MONTH_NUMBER_START);

/** The year a day falls in, as 'YYYY'. */
export const yearOf = (day: string): string => day.slice(0, YEAR_TEXT_LENGTH);

/** The month of a day as a number from 1 to 12. */
export const monthNumberOf = (day: string): number => Number(day.slice(MONTH_NUMBER_START, MONTH_TEXT_LENGTH));

/** The first day of a month, from the month as 'YYYY-MM'. Text that is not a month gives text that is not a day. */
export const monthStart = (month: string): string => `${month}-01`;

/** The first day of a month, from the year and the month as numbers, the month from 1 to 12. */
export const firstDayOfMonth = (year: number, month: number): string =>
  monthStart(`${yearText(year)}-${String(month).padStart(TWO_DIGITS, '0')}`);

/** The last day of a month, from the year and the month as numbers; null when the app keeps no such month. */
export function lastDayOfMonth(year: number, month: number): string | null {
  return monthBounds(monthOf(firstDayOfMonth(year, month)))?.to ?? null;
}

/**
 * The same day and month a number of years later (earlier when negative). 29 February in a year
 * without one is 1 March: the day after 28 February, as the days sort.
 */
export function shiftYears(day: string, years: number): string {
  const year = Number(day.slice(0, YEAR_TEXT_LENGTH)) + years;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return `${yearText(year)}${!leap && day.endsWith('-02-29') ? '-03-01' : day.slice(YEAR_TEXT_LENGTH)}`;
}

/** Today, or the given moment, as a day in the device's time zone. */
export function localDay(date = new Date()): string {
  return `${yearText(date.getFullYear())}-${String(date.getMonth() + 1).padStart(TWO_DIGITS, '0')}-${String(date.getDate()).padStart(TWO_DIGITS, '0')}`;
}

/** Midnight UTC of a real 'YYYY-MM-DD' day from year 1 on; null for anything else. */
export function parseDay(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < FIRST_DAY) return null;
  const [year, month, day] = value.split('-').map(Number),
    date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(0, 0, 0, 0);
  return utcDay(date) === value ? date : null;
}

/**
 * The day `days` after `day` (before it when negative). Null when `day` is not a day, or when
 * the result would be before the first day or after the last.
 */
export function addDays(day: string, days: number): string | null {
  const date = parseDay(day);
  if (!date) return null;
  date.setUTCDate(date.getUTCDate() + days);
  // Further than a date can hold, there is no day to write.
  if (!Number.isFinite(date.getTime())) return null;
  const value = utcDay(date);
  return parseDay(value) ? value : null;
}

/**
 * The day `days` after `day`, or the last day there is when there is no such day: for an end
 * that then stands for "no end".
 */
export const addDaysOrLast = (day: string, days: number): string => addDays(day, days) ?? LAST_DAY;

/** The same day number in another month, or that month's last day when it is shorter. */
export function dayInMonth(day: string, month: string): string | null {
  const first = parseDay(monthStart(month)),
    previous = parseDay(day);
  if (!first || !previous) return null;
  const last = new Date(first);
  last.setUTCMonth(last.getUTCMonth() + 1);
  last.setUTCDate(0);
  const date = Math.min(previous.getUTCDate(), last.getUTCDate());
  first.setUTCDate(date);
  return utcDay(first);
}

/** The first and the last day of a month; null when `month` is not one. */
export function monthBounds(month: string): { readonly from: string; readonly to: string } | null {
  const from = dayInMonth(FIRST_DAY, month);
  const to = dayInMonth(LAST_DAY, month);
  return from && to ? { from, to } : null;
}

/** The first instant after `day` in the browser's time zone, as ISO text. */
export function endOfDay(day: string): string {
  const parsed = parseDay(day);
  if (!parsed) throw new RangeError('Invalid inspection date.');
  const next = new Date(0);
  next.setFullYear(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate() + 1);
  next.setHours(0, 0, 0, 0);
  return next.toISOString();
}

/** A day as a person reads it in their language. Text that is not a day is returned as it is. */
export function formatDay(day: string, locale: string, style: DayStyle = 'medium'): string {
  const date = parseDay(day);
  return date ? dayFormat(locale, style).format(date) : day;
}

/** The day an instant (ISO text) falls on where the person is, as `formatDay` writes it. Text that is not an instant is returned as it is. */
export function formatInstantDay(at: string, locale: string): string {
  const date = new Date(at);
  return Number.isNaN(date.getTime()) ? at : formatDay(localDay(date), locale);
}

/** A month (`2026-03`) and its year as a person reads them. Text that is not a month is returned as it is. */
export function formatMonth(month: string, locale: string, style: MonthStyle = 'long'): string {
  const date = parseDay(monthStart(month));
  return date ? monthFormat(locale, style).format(date) : month;
}

/**
 * Two days as one range in the medium style, with what they share written once
 * ("5 – 9 Mar 2026"). When either is not a day, each is written as `formatDay` writes it.
 */
export function formatDayRange(start: string, end: string, locale: string): string {
  const from = parseDay(start),
    to = parseDay(end);
  if (!from || !to) return `${formatDay(start, locale)} – ${formatDay(end, locale)}`;
  return dayFormat(locale, 'medium').formatRange(from, to);
}

/** Whether a date falls on a Saturday or a Sunday, in UTC. */
export const isWeekend = (date: Date): boolean => date.getUTCDay() === SUNDAY || date.getUTCDay() === SATURDAY;

/** Whether a day falls on a Saturday or a Sunday. Text that is not a day does not. */
export function isWeekendDay(day: string): boolean {
  const date = parseDay(day);
  return !!date && isWeekend(date);
}

/** How many days after the Monday of its week a date falls, in UTC: a week starts on Monday. */
export const daysAfterMonday = (date: Date): number => (date.getUTCDay() + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK;

/** The Monday of the week a day is in: the first day there is is one. Text that is not a day is returned as it is. */
export function weekStart(day: string): string {
  const date = parseDay(day);
  return (date && addDays(day, -daysAfterMonday(date))) ?? day;
}

/** Entries grouped by their day, each day's in the order given; entries without a day are left out. */
export function entriesByDate<Entry extends { readonly date?: string }>(
  entries: readonly Entry[],
): Map<string, Entry[]> {
  const byDate = new Map<string, Entry[]>();
  for (const entry of entries) {
    if (!entry.date) continue;
    const sameDay = byDate.get(entry.date);
    if (sameDay) sameDay.push(entry);
    else byDate.set(entry.date, [entry]);
  }
  return byDate;
}

// A year written with four digits.
const yearText = (year: number): string => String(year).padStart(YEAR_TEXT_LENGTH, '0');

function dayFormat(locale: string, style: DayStyle): Intl.DateTimeFormat {
  const key = `${locale} ${style}`;
  let format = dayFormats.get(key);
  if (!format) {
    const month = style === 'long' ? 'long' : 'short';
    format = new Intl.DateTimeFormat(locale, { day: 'numeric', month, year: 'numeric', timeZone: 'UTC' });
    dayFormats.set(key, format);
  }
  return format;
}

function monthFormat(locale: string, style: MonthStyle): Intl.DateTimeFormat {
  const key = `${locale} ${style}`;
  let format = monthFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, { month: style, year: 'numeric', timeZone: 'UTC' });
    monthFormats.set(key, format);
  }
  return format;
}
