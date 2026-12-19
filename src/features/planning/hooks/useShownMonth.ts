/*
 * The month a planner calendar shows. It follows the calendar's day: a new day shows its month,
 * and a cleared day leaves the month where it was. Before the calendar has a day it shows the
 * month of the fallback. A step to another month is kept until the day changes again.
 */

import { useState } from 'react';

import { useChanged } from '@/shared/hooks/useChanged';
import { monthOf } from '@/shared/units/days';

export type ShownMonth = {
  readonly month: string;
  readonly showMonth: (month: string) => void;
};

/** The month shown and the way to show another. */
export function useShownMonth(day: string | undefined, fallback: string): ShownMonth {
  const [month, setMonth] = useState(() => (day ? monthOf(day) : undefined));
  if (useChanged([day]) && day) setMonth(monthOf(day));
  return { month: month ?? monthOf(fallback), showMonth: (next) => setMonth(next) };
}
