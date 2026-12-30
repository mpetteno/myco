/*
 * What the calendar beside Actual state shows of the garden's work: the entries after its
 * filters, those of the day, the one Actual state shows, the dates to step to, the start
 * of the history and the harvests of the day.
 */

import { withAreaNumbers } from '@/domain/activities/areaMark';
import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import { gardenBedKey } from '@/domain/calendar/gardenBedKey';
import type {
  AdjacentDates,
  AgendaBeds,
  AgendaSelection,
  CalendarHistory,
  CalendarPanelSource,
  CalendarPanelState,
  HistoryStart,
  WholeDay,
} from '@/features/actual-state/types/gardenCalendar';
import { isWholeDay, shownScene, undoable } from '@/features/actual-state/utils/shownState';
import { useHarvestCalendar } from '@/features/calendar/hooks/useHarvestCalendar';
import type { HarvestCalendar } from '@/features/calendar/hooks/useHarvestCalendar';
import { useToday } from '@/shared/hooks/useToday';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatDay, monthOf } from '@/shared/units/days';

import { useCalendarFilters } from './useCalendarFilters';
import type { CalendarFilterState, CalendarFilterValues } from './useCalendarFilters';

/** The calendar's work, as its parts take it. */
export type GardenCalendarWork = {
  filters: CalendarFilterState;
  harvest: HarvestCalendar;
  /** The entries after the filters, and those of the day shown. */
  filtered: readonly CalendarEntry[];
  daily: readonly CalendarEntry[];
  /** The title of the record or activity shown. */
  title: string;
  /** Set while the whole day is shown, with no activity of it selected. */
  wholeDay: WholeDay | undefined;
  history: CalendarHistory;
  adjacent: AdjacentDates;
  selection: AgendaSelection;
  beds: AgendaBeds;
  /** Whether what is shown can be managed: a record, a planned activity or one with a layout. */
  manageable: boolean;
};

/** The work the calendar shows; the harvests are read only while the calendar itself is shown. */
export function useGardenCalendar(
  source: CalendarPanelSource,
  status: CalendarPanelState,
  hasForm: boolean,
): GardenCalendarWork {
  const { t, locale } = useI18n();
  const filters = useCalendarFilters();
  const { shownState, entries, records, garden, bedId } = source;
  const today = useToday();
  const day = shownState.date;
  const gardens = [garden];
  const harvestBedId = bedId ?? filters.filters.bed;
  const harvest = useHarvestCalendar({
    visible: status.visible && !hasForm && !status.refreshing,
    gardens,
    records,
    month: monthOf(day),
    day,
    today,
    span: 'day',
    bedKey: harvestBedId ? gardenBedKey(garden.id, harvestBedId) : undefined,
  });
  const choices = new Map(
    entries.flatMap((entry) => (entry.bedId && entry.bedName ? [[entry.bedId, entry.bedName] as const] : [])),
  );
  for (const location of harvest.beds.values()) choices.set(location.id, location.name);
  const scoped = bedId ? entries.filter((entry) => !entry.bedId || entry.bedId === bedId) : entries;
  const first = status.historyReady ? scoped.find((entry) => entry.status === 'completed') : undefined;
  const filtered = filterEntries(scoped, filters.filters, bedId);
  const daily = filtered.filter((entry) => entry.date === day);
  const record = shownState.kind === 'recorded' ? shownState.record : undefined;
  const activity = shownState.kind === 'empty' ? undefined : shownState.activity;
  const wholeDay = isWholeDay(shownState);
  const entry = daily.find((entry) =>
    record ? !wholeDay && entry.record?.id === record.id : activity && entry.activity?.id === activity.id,
  );
  const completed = scoped.filter((entry) => entry.date === day && entry.status === 'completed').length;
  const layout = shownScene(shownState);
  return {
    filters,
    harvest,
    filtered,
    daily,
    title: entry?.title ?? shownTitle(record ?? activity),
    wholeDay: wholeDay ? { completed } : undefined,
    history: { first, start: first ? historyMarker(first.date, t, locale) : undefined },
    adjacent: adjacentDates(filtered, day),
    selection: { entry, outcomeShown: !wholeDay && !!record?.plantOutcome },
    beds: { choices, bedId },
    manageable: !!(
      record ||
      undoable(shownState) ||
      (shownState.kind === 'planned' && (activity?.status === 'planned' || layout))
    ),
  };
}

// The dates with activities on either side of the day; the entries come in the order of their dates.
function adjacentDates(entries: readonly CalendarEntry[], day: string): AdjacentDates {
  return {
    previous: entries.filter((entry) => entry.date < day).at(-1)?.date,
    next: entries.find((entry) => entry.date > day)?.date,
  };
}

// The mark on the day of the first recorded activity.
function historyMarker(date: string, t: Translator, locale: string): HistoryStart {
  return { date, label: t('workspace.activityHistoryStart', { date: formatDay(date, locale) }), symbol: '⚑' };
}

// A bed filter does nothing when the calendar is already limited to one bed.
function filterEntries(
  entries: readonly CalendarEntry[],
  { status, activity, bed }: CalendarFilterValues,
  bedId: string | undefined,
): readonly CalendarEntry[] {
  return entries.filter(
    (entry) =>
      (!status || entry.status === status) &&
      (!activity || entry.activityType === activity) &&
      (!bed || !!bedId || entry.bedId === bed),
  );
}

// The title of the record or of the work the garden is shown at, with the numbers of its areas.
const shownTitle = (work: { readonly title: string; readonly areaNumbers?: string | undefined } | undefined) =>
  work ? withAreaNumbers(work.title, work.areaNumbers) : '';
