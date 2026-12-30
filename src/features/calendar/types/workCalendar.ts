/*
 * What the work calendar is given by the workspace, the dates it shows and the filters of its
 * agenda. See docs/actual-state.md.
 */

import type { ActivityType } from '@/domain/activities/activities';
import type { CalendarEntry, WorkStatus } from '@/domain/calendar/calendarEntries';
import type { CalendarScope } from '@/features/calendar/utils/workScope';

/** How the calendar reaches the workspace: whether it is open, the day it opens on, opening an entry, recording one, planning on a day. */
export type CalendarHost = {
  /** Open, also while something covers it. Each opening shows the month of `initialDay`. */
  open?: boolean;
  initialDay?: string;
  onEntry: (entry: CalendarEntry) => Promise<void>;
  /** Opens the confirmation that planned work was done. */
  onRecord: (entry: CalendarEntry) => Promise<void>;
  onPlan: (day: string, title?: string) => void;
  /** Adds work without a draft; absent until the garden's beds are read. */
  onAdd?: (day: string) => void;
};

/** Reading the work again: off while a read runs. */
export type WorkRefresh = { readonly disabled: boolean; readonly onRefresh: () => void };

/** Which gardens, beds, statuses and activity types the agenda shows. */
export type CalendarFilters = {
  scope: CalendarScope;
  selectedGardenIds: readonly string[];
  bedKey: string;
  /** One status, or '' for the active ones. */
  status: WorkStatus | '';
  /** One activity, or '' for every activity. */
  activity: ActivityType | '';
};

/** What the agenda lists: one day, the month in the grid, or every date. */
export type AgendaRange =
  | { readonly kind: 'day'; readonly day: string }
  | { readonly kind: 'month' }
  | { readonly kind: 'all' };

/** The month in the grid and the agenda's range, with the moves between them. */
export type CalendarDates = {
  readonly month: string;
  readonly range: AgendaRange;
  readonly showMonth: (month: string) => void;
  readonly showDay: (day: string) => void;
  readonly showWholeMonth: () => void;
  readonly showAllDates: () => void;
};

/** The applied filters, the values the fields show, and the moves of the phone's draft. */
export type WorkFilterState = {
  readonly current: CalendarFilters;
  /** The draft while the phone sheet is open, else the applied filters. */
  readonly values: CalendarFilters;
  readonly count: number;
  readonly drafting: boolean;
  readonly change: (change: Partial<CalendarFilters>) => void;
  readonly startDraft: () => void;
  readonly clearDraft: () => void;
  readonly closeDraft: () => void;
  readonly applyDraft: () => void;
};
