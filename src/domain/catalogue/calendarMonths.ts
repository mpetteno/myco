import { MONTHS_PER_YEAR } from '@/domain/calendar/days';

/** A month has the same name in every year, so any year serves to ask for it. */
const ANY_YEAR = 2024;

/** The most windows one calendar entry keeps. */
export const MAX_MONTH_WINDOWS = 24;

export type MonthWindow = { readonly start_month: number; readonly end_month: number };
export const monthInWindow = (month: number, start: number, end: number): boolean =>
  start <= end ? month >= start && month <= end : month >= start || month <= end;
export function normalizeWindows(windows: readonly MonthWindow[]): MonthWindow[] {
  const months = new Set<number>();
  for (const window of windows) {
    if (
      ![window.start_month, window.end_month].every(
        (month) => Number.isInteger(month) && month >= 1 && month <= MONTHS_PER_YEAR,
      )
    )
      throw new Error('Months must be between 1 and 12.');
    for (let month = 1; month <= MONTHS_PER_YEAR; month++)
      if (monthInWindow(month, window.start_month, window.end_month)) months.add(month);
  }
  if (months.size === MONTHS_PER_YEAR) return [{ start_month: 1, end_month: MONTHS_PER_YEAR }];
  const ranges: MonthWindow[] = [];
  for (let month = 1; month <= MONTHS_PER_YEAR; month++) {
    if (!months.has(month) || months.has(month === 1 ? MONTHS_PER_YEAR : month - 1)) continue;
    let end = month;
    while (months.has((end % MONTHS_PER_YEAR) + 1)) end = (end % MONTHS_PER_YEAR) + 1;
    ranges.push({ start_month: month, end_month: end });
  }
  return ranges;
}
export const monthName = (month: number, locale: string, format: 'short' | 'long' = 'short'): string =>
  new Intl.DateTimeFormat(locale, { month: format, timeZone: 'UTC' }).format(
    new Date(Date.UTC(ANY_YEAR, month - 1, 1)),
  );
export function formatWindows(windows: readonly MonthWindow[], locale: string): string {
  return normalizeWindows(windows)
    .map((window) =>
      window.start_month === window.end_month
        ? monthName(window.start_month, locale)
        : `${monthName(window.start_month, locale)}–${monthName(window.end_month, locale)}`,
    )
    .join('; ');
}
