/*
 * The filters of the calendar agenda: by status, activity and bed. On a computer they show
 * inline and apply as they change; on a phone they open in a sheet and apply together.
 */

import { useState } from 'react';

export type CalendarFilterValues = { status: string; activity: string; bed: string };

export type CalendarFilters = {
  readonly filters: CalendarFilterValues;
  readonly setFilters: (filters: CalendarFilterValues) => void;
  /** Whether the inline filters are shown, on a computer. */
  readonly filtersOpen: boolean;
  readonly setFiltersOpen: (open: boolean) => void;
  /** The filters being chosen in the phone sheet, while it is open. */
  readonly staged?: CalendarFilterValues;
  readonly setStaged: (staged: CalendarFilterValues | undefined) => void;
};

export const emptyFilters: CalendarFilterValues = { status: '', activity: '', bed: '' };

/** The agenda's filters, none set at first. */
export function useCalendarFilters(): CalendarFilters {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState(emptyFilters);
  const [staged, setStaged] = useState<CalendarFilterValues>();
  return { filters, setFilters, filtersOpen, setFiltersOpen, staged, setStaged };
}
