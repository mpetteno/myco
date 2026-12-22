/*
 * The filters of the calendar agenda: by status, activity and bed. On a computer they show
 * inline and apply as they change; on a phone they open in a sheet whose draft applies together
 * (the rule of every filter sheet, shared/ui/filterDraft.ts).
 */

import { useReducer, useState } from 'react';

import type { ActivityType } from '@/domain/activities/activities';
import type { WorkStatus } from '@/domain/calendar/calendarEntries';
import { filterDraft } from '@/shared/ui/filterDraft';

/** The status and activity the agenda shows, each '' for every one, and its bed. */
export type CalendarFilterValues = { status: WorkStatus | ''; activity: ActivityType | ''; bed: string };

export type CalendarFilterState = {
  readonly filters: CalendarFilterValues;
  /** The filters being chosen in the phone sheet, while it is open. */
  readonly staged?: CalendarFilterValues;
  /** Whether the inline filters are shown, on a computer. */
  readonly filtersOpen: boolean;
  readonly toggleFilters: () => void;
  /** Changes the filters applied, from the inline fields; a sheet's draft left behind goes. */
  readonly change: (change: Partial<CalendarFilterValues>) => void;
  /** Changes the sheet's draft. */
  readonly changeSheet: (change: Partial<CalendarFilterValues>) => void;
  readonly openSheet: () => void;
  readonly clearSheet: () => void;
  readonly closeSheet: () => void;
  readonly applySheet: () => void;
};

const emptyFilters: CalendarFilterValues = { status: '', activity: '', bed: '' };

/** The agenda's filters, none set at first. */
export function useCalendarFilters(): CalendarFilterState {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [state, send] = useReducer(filterDraft<CalendarFilterValues>, { applied: emptyFilters });
  return {
    filters: state.applied,
    staged: state.draft,
    filtersOpen,
    toggleFilters: () => setFiltersOpen(!filtersOpen),
    // A sheet left open when the layout became a computer's is hidden: its draft goes, so the
    // change applies.
    change: (change) => {
      send({ type: 'closed' });
      send({ type: 'changed', change });
    },
    changeSheet: (change) => send({ type: 'changed', change }),
    openSheet: () => send({ type: 'started' }),
    clearSheet: () => send({ type: 'cleared', empty: emptyFilters }),
    closeSheet: () => send({ type: 'closed' }),
    applySheet: () => send({ type: 'applied' }),
  };
}
