/*
 * What the calendar beside Actual state is given: the work it shows, the state of the
 * workspace around it, and where its choices lead. See docs/actual-state.md.
 */

import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import type { GardenListItem } from '@/domain/gardens/gardenDocument';
import type { ListedRecord } from '@/domain/records/records';
import type { ShownState } from '@/features/actual-state/utils/shownState';
import type { CareGarden } from '@/features/calendar/types/careDue';

/** The day shown and the work of the garden. */
export type CalendarPanelSource = {
  readonly shownState: ShownState;
  readonly entries: readonly CalendarEntry[];
  readonly records: readonly ListedRecord[];
  readonly garden: GardenListItem;
  /** The bed the calendar is limited to, when Actual state shows one bed. */
  readonly bedId?: string;
  /** What the care to do is worked out from, of the garden or of that bed; none unless the garden shown is the latest. */
  readonly care?: CareGarden;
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
  /** The day has a record on or before it, which could not be read: nothing shown does not mean none. */
  readonly unread?: boolean;
};

/** Where a choice in the calendar leads. */
export type CalendarNavigation = {
  readonly onDay: (date: string) => void;
  readonly onToday: () => void;
  /** Back to the day an activity was opened from. */
  readonly onBackToDay?: () => void;
  readonly onEntry: (entry: CalendarEntry) => void;
};

/** The buttons of the panel itself. */
export type CalendarPanel = {
  readonly onRefresh: () => void;
  readonly onClose: () => void;
  readonly onFullCalendar?: () => void;
  /** Adds work without a draft on a day; absent until the garden's beds are read. */
  readonly onAdd?: (day: string) => void;
};

/** The mark on the day of the first recorded activity. */
export type HistoryStart = {
  readonly date: string;
  readonly label: string;
  readonly symbol: string;
};

/** The first recorded activity and the mark on its day. */
export type CalendarHistory = { readonly first?: CalendarEntry; readonly start?: HistoryStart };

/** The garden as a whole day left it: how many activities the calendar lists as completed on the day. */
export type WholeDay = { readonly completed: number };

/** The nearest dates before and after the day shown with an activity the filters let through. */
export type AdjacentDates = { readonly previous?: string; readonly next?: string };

/** The activity open in Actual state, if it is on this day; none while the whole day is shown. */
export type AgendaSelection = {
  readonly entry?: CalendarEntry;
  /** Whether its plant outcome is shown above, with its notes. */
  readonly outcomeShown: boolean;
};

/** The beds with work, by id, offered unless the calendar is limited to one bed. */
export type AgendaBeds = { readonly choices: ReadonlyMap<string, string>; readonly bedId?: string };
