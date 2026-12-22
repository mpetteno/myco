/*
 * How a day of the month grid looks and takes focus: its colours from the date advice, the
 * day that is in the tab order, and arrow-key moves between days; and the month a step of the
 * grid leads to.
 */

import type { KeyboardEvent } from 'react';

import type { DayDecoration } from '@/features/calendar/types/monthGrid';
import { DAYS_PER_WEEK, utcMonth, parseDay } from '@/shared/units/days';

/** The background of a day: suggested, recommended, or a possible day. */
export function dayFill(decoration: DayDecoration | undefined): string {
  if (decoration?.tone === 'suggested') return 'bg-amber-100 dark:bg-amber-950';
  if (decoration?.tone === 'recommended') return 'bg-green-100 dark:bg-green-900';
  return decoration?.possible ? 'bg-blue-100 dark:bg-blue-950' : '';
}

/** The outline of a day: suggested, possible, recommended, or inside the regional window. */
export function dayRing(decoration: DayDecoration | undefined): string {
  if (decoration?.tone === 'suggested') return 'ring-2 ring-inset ring-amber-600 dark:ring-amber-400';
  if (decoration?.possible) return 'ring-1 ring-inset ring-blue-500 dark:ring-blue-400';
  if (decoration?.tone === 'recommended') return 'ring-1 ring-inset ring-green-500 dark:ring-green-400';
  return decoration?.tone === 'regional' ? 'ring-1 ring-inset ring-stone-400 dark:ring-stone-500' : '';
}

/** The day in the tab order: the last focused one in this month, else the chosen day or the 1st, never before minDay. */
export function gridFocusDay(
  focus: { readonly month: string; readonly day: string } | undefined,
  month: string,
  day: string,
  minDay?: string,
): string {
  const preferred = preferredDay(focus, month, day);
  return minDay && minDay.startsWith(month) && preferred < minDay ? minDay : preferred;
}

/** The month `delta` months after `month`, or nothing when the calendar has no such month. */
export function monthAfter(month: string, delta: number): string | undefined {
  const first = parseDay(`${month}-01`);
  if (!first) return undefined;
  first.setUTCMonth(first.getUTCMonth() + delta);
  const value = utcMonth(first);
  return /^\d{4}-\d{2}$/.test(value) && value >= '0001-01' ? value : undefined;
}

/** Moves focus to the neighbouring enabled day for an arrow, Home or End key. */
export function moveDayFocus(event: KeyboardEvent<HTMLButtonElement>, index: number): void {
  const offsets: Record<string, number> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -DAYS_PER_WEEK,
    ArrowDown: DAYS_PER_WEEK,
    Home: -(index % DAYS_PER_WEEK),
    End: DAYS_PER_WEEK - 1 - (index % DAYS_PER_WEEK),
  };
  const offset = offsets[event.key];
  if (offset === undefined) return;
  event.preventDefault();
  event.currentTarget.parentElement
    ?.querySelector<HTMLButtonElement>(`[data-month-day="${index + offset}"]:enabled`)
    ?.focus();
}

function preferredDay(focus: { readonly month: string; readonly day: string } | undefined, month: string, day: string) {
  if (focus?.month === month) return focus.day;
  return day.startsWith(month) ? day : `${month}-01`;
}
