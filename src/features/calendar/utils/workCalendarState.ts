/*
 * The work calendar's state: the month in the grid, what the agenda lists and the filters, with
 * the phone's draft of them while its sheet is open. One reducer of named events changes it;
 * choosing overdue work opens all dates unless a day is shown. See docs/activities.md.
 */

import type { AgendaRange, CalendarFilters } from '@/features/calendar/types/workCalendar';
import { monthOf } from '@/shared/units/days';

export type WorkCalendarState = {
  /** The month in the grid, as YYYY-MM. */
  readonly month: string;
  readonly range: AgendaRange;
  /** The filters the calendar applies. */
  readonly filters: CalendarFilters;
  /** The phone sheet's draft of the filters while it is open. */
  readonly draft?: CalendarFilters;
};

export type WorkCalendarEvent =
  | { readonly type: 'monthShown'; readonly month: string }
  | { readonly type: 'dayShown'; readonly day: string }
  | { readonly type: 'wholeMonthShown' }
  | { readonly type: 'allDatesShown' }
  | { readonly type: 'filtersChanged'; readonly change: Partial<CalendarFilters> }
  | { readonly type: 'draftStarted' }
  | { readonly type: 'draftCleared'; readonly gardenId: string }
  | { readonly type: 'draftClosed' }
  | { readonly type: 'draftApplied' };

/** The month of firstDay, all dates in the agenda, and the work of the garden. */
export function initialWorkCalendar(gardenId: string, firstDay: string): WorkCalendarState {
  return { month: monthOf(firstDay), range: { kind: 'all' }, filters: gardenFilters(gardenId) };
}

export function workCalendarReducer(state: WorkCalendarState, event: WorkCalendarEvent): WorkCalendarState {
  switch (event.type) {
    case 'monthShown':
      return { ...state, month: event.month, range: { kind: 'month' } };
    case 'dayShown':
      return { ...state, month: monthOf(event.day), range: { kind: 'day', day: event.day } };
    case 'wholeMonthShown':
      return { ...state, range: { kind: 'month' } };
    case 'allDatesShown':
      return { ...state, range: { kind: 'all' } };
    case 'filtersChanged':
      return state.draft
        ? { ...state, draft: { ...state.draft, ...event.change } }
        : withFilters(state, { ...state.filters, ...event.change });
    case 'draftStarted':
      return { ...state, draft: state.filters };
    case 'draftCleared':
      return { ...state, draft: gardenFilters(event.gardenId) };
    case 'draftClosed':
      return { ...state, draft: undefined };
    case 'draftApplied':
      return state.draft ? withFilters({ ...state, draft: undefined }, state.draft) : state;
  }
}

/** The day the agenda shows, or '' for the whole month or all dates. */
export function shownDay(range: AgendaRange): string {
  return range.kind === 'day' ? range.day : '';
}

/** How many filters narrow the work of the garden: other gardens, a bed, a status, an activity. */
export function activeFilterCount({ scope, bed, status, activity }: CalendarFilters): number {
  return Number(scope !== 'current') + Number(!!bed) + Number(!!status) + Number(!!activity);
}

// The filters applied; overdue work chosen anew opens all dates, unless a day is shown.
function withFilters(state: WorkCalendarState, filters: CalendarFilters): WorkCalendarState {
  const overdue = filters.status === 'overdue' && state.filters.status !== 'overdue';
  return { ...state, filters, range: overdue && state.range.kind !== 'day' ? { kind: 'all' } : state.range };
}

// The filters of one garden's work, nothing else chosen.
function gardenFilters(gardenId: string): CalendarFilters {
  return { scope: 'current', selected: [gardenId], bed: '', status: '', activity: '' };
}
