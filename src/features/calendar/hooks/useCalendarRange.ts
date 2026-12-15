/*
 * The dates the work calendar shows: the month in the grid, and in the agenda one day, the
 * whole month or all dates.
 */

import { useState } from 'react';

import { monthOf } from '@/domain/calendar/days';
import { dayKey } from '@/domain/records/gardenHistory';

/** The month shown and the agenda's range, with the moves between them. */
export type CalendarRange = {
  readonly month: string;
  /** The chosen day, or '' for the whole month or all dates. */
  readonly day: string;
  readonly allDates: boolean;
  readonly showMonth: (month: string) => void;
  readonly showDay: (day: string) => void;
  readonly showWholeMonth: () => void;
  readonly showAllDates: () => void;
  /** Forgets the day when nobody is signed in, and opens all dates for overdue work. */
  readonly statusChanged: (status: string, userId: string | undefined) => void;
};

/** Starts on the month of initialDay, or of today, with all dates in the agenda. */
export function useCalendarRange(initialDay: string | undefined): CalendarRange {
  const [month, setMonth] = useState(() => monthOf(initialDay ?? dayKey())),
    [day, setDay] = useState(''),
    [allDates, setAllDates] = useState(true);
  function showMonth(value: string) {
    setMonth(value);
    setDay('');
    setAllDates(false);
  }
  function showDay(value: string) {
    setDay(value);
    setMonth(monthOf(value));
    setAllDates(false);
  }
  function showRange(all: boolean) {
    setDay('');
    setAllDates(all);
  }
  function statusChanged(status: string, userId: string | undefined) {
    if (!userId) setDay('');
    if ((!userId || !day) && status === 'overdue') setAllDates(true);
  }
  return {
    month,
    day,
    allDates,
    showMonth,
    showDay,
    showWholeMonth: () => showRange(false),
    showAllDates: () => showRange(true),
    statusChanged,
  };
}
