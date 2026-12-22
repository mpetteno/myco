/*
 * What the calendar beside Actual state is given: the work it shows, the state of the
 * workspace around it, and where its choices lead. See docs/history.md.
 */

import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import type { GardenListItem } from '@/domain/gardens/gardenDocument';
import type { ListedRecord } from '@/domain/records/records';
import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';

/** The day shown and the work of the garden. */
export type CalendarSource = {
  readonly inspection: GardenInspection;
  readonly entries: readonly CalendarEntry[];
  readonly records: readonly ListedRecord[];
  readonly garden: GardenListItem;
  /** The bed the calendar is limited to, when Actual state shows one bed. */
  readonly bedId?: string;
};

/** What the workspace is doing. */
export type CalendarStatus = {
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
