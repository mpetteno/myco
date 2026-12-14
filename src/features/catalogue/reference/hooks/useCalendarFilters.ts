/*
 * The growing calendar's filters: the month or the whole year, the crop search, one activity and
 * the garden's crops only. They start on the current month with nothing else chosen.
 */

import { useState } from 'react';

import type { CalendarFilters } from '@/features/catalogue/reference/types/growingCalendar';

/** The calendar filters and their setters. */
export function useCalendarFilters(): CalendarFilters {
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const [annual, setAnnual] = useState(false);
  const [search, setSearch] = useState('');
  const [activity, setActivity] = useState('');
  const [gardenOnly, setGardenOnly] = useState(false);
  return { month, setMonth, annual, setAnnual, search, setSearch, activity, setActivity, gardenOnly, setGardenOnly };
}
