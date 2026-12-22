/*
 * The filters of the calendar agenda: by status, activity and bed. On a computer they show
 * inline and apply as they change; on a phone they open in a sheet whose draft applies together
 * (the rule of every filter sheet, shared/ui/filterDraft.ts).
 */

import { useReducer, useState } from 'react';

import { filterDraft } from '@/shared/ui/filterDraft';

export type CalendarFilterValues = { status: string; activity: string; bed: string };

export type CalendarFilters = {
  readonly filters: CalendarFilterValues;
  /** The filters being chosen in the phone sheet, while it is open. */
  readonly staged?: CalendarFilterValues;
  /** Whether the inline filters are shown, on a computer. */
  readonly filtersOpen: boolean;
  readonly toggleFilters: () => void;
  /** Changes the sheet's draft while it is open, and the filters applied otherwise. */
  readonly change: (change: Partial<CalendarFilterValues>) => void;
  readonly openSheet: () => void;
  readonly clearSheet: () => void;
  readonly closeSheet: () => void;
  readonly applySheet: () => void;
};

const emptyFilters: CalendarFilterValues = { status: '', activity: '', bed: '' };

/** The agenda's filters, none set at first. */
export function useCalendarFilters(): CalendarFilters {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [state, send] = useReducer(filterDraft<CalendarFilterValues>, { applied: emptyFilters });
  return {
    filters: state.applied,
    staged: state.draft,
    filtersOpen,
    toggleFilters: () => setFiltersOpen(!filtersOpen),
    change: (change) => send({ type: 'changed', change }),
    openSheet: () => send({ type: 'started' }),
    clearSheet: () => send({ type: 'cleared', empty: emptyFilters }),
    closeSheet: () => send({ type: 'closed' }),
    applySheet: () => send({ type: 'applied' }),
  };
}
