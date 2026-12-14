/*
 * Calendar days as the app keeps them: 'YYYY-MM-DD' text, which sorts in date
 * order. A month is 'YYYY-MM'.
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

/** Whether a date falls on a Saturday or a Sunday, in UTC. */
export const isWeekend = (date: Date): boolean => date.getUTCDay() === SUNDAY || date.getUTCDay() === SATURDAY;
