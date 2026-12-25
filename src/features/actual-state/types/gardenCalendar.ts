/*
 * What the calendar beside Actual state is given: the work it shows, the state of the
 * workspace around it, and where its choices lead. See docs/actual-state.md.
 */

import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import type { GardenListItem } from '@/domain/gardens/gardenDocument';
import type { ListedRecord } from '@/domain/records/records';
import type { ShownState } from '@/features/actual-state/utils/shownState';

/** The day shown and the work of the garden. */
export type CalendarPanelSource = {
  readonly shownState: ShownState;
  readonly entries: readonly CalendarEntry[];
  readonly records: readonly ListedRecord[];
  readonly garden: GardenListItem;
  /** The bed the calendar is limited to, when Actual state shows one bed. */
  readonly bedId?: string;
};

/** What the workspace is doing. */
export type CalendarPanelState = {
  readonly visible: boolean;
  readonly busy: boolean;
  readonly refreshing: boolean;
  /** Whether the recorded work has loaded, so an empty history means there is none. */
  readonly historyReady: boolean;
  /** Whether the version of the day is still being read. */
  readonly reading?: boolean;
};

/** Where a choice in the calendar leads. */
export type CalendarNavigation = {
  readonly onDay: (date: string) => void;
  readonly onToday: () => void;
  /** Back to the day an activity was opened from. */
  readonly onBackToDay?: () => void;
  readonly onEntry: (entry: CalendarEntry) => void;
  readonly onRecord: (record: ListedRecord) => void;
};

/** The buttons of the panel itself. */
export type CalendarPanel = {
  readonly onRefresh: () => void;
  readonly onClose: () => void;
  readonly onFullCalendar?: () => void;
};

/** The mark on the day of the first recorded activity. */
export type HistoryStart = {
  readonly date: string;
  readonly label: string;
  readonly symbol: string;
};

/** The first recorded activity and the mark on its day. */
export type CalendarHistory = { readonly first?: CalendarEntry; readonly start?: HistoryStart };

/** The records just before and after the one shown, to step through the history. */
export type AdjacentRecords = { readonly previous?: ListedRecord; readonly next?: ListedRecord };

/** The activity open in Actual state, if it is on this day. */
export type AgendaSelection = {
  readonly entry?: CalendarEntry;
  /** Whether its plant outcome is shown above, with its notes. */
  readonly outcomeShown: boolean;
};

/** The beds with work, by id, offered unless the calendar is limited to one bed. */
export type AgendaBeds = { readonly choices: ReadonlyMap<string, string>; readonly bedId?: string };
