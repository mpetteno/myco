/*
 * What the calendar beside Actual state shows of the garden's work: the entries after its
 * filters, those of the day, the one Actual state shows, the records to step to, the start
 * of the history and the harvests of the day.
 */

import { useMemo } from 'react';

import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import { recordWords } from '@/domain/records/composterChange';
import { compareRecords } from '@/domain/records/records';
import type {
  AdjacentRecords,
  AgendaBeds,
  AgendaSelection,
  CalendarHistory,
  CalendarPanelSource,
  CalendarPanelState,
  HistoryStart,
} from '@/features/actual-state/types/gardenCalendar';
import { shownScene } from '@/features/actual-state/utils/shownState';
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
  history: CalendarHistory;
  adjacent: AdjacentRecords;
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
    bedKey: harvestBedId ? `${garden.id}:${harvestBedId}` : undefined,
  });
  // Kept by hand: it sorts every record of the garden, and compiled without it the list is sorted again on every render.
  const steppedRecords = useMemo(() => calendarRecords(records, bedId), [records, bedId]);
  const choices = new Map(
    entries.flatMap((entry) => (entry.bedId && entry.bedName ? [[entry.bedId, entry.bedName] as const] : [])),
  );
  for (const location of harvest.beds.values()) choices.set(location.id, location.name);
  const scoped = bedId ? entries.filter((entry) => !entry.bedId || entry.bedId === bedId) : entries;
  const first = status.historyReady ? scoped.find((entry) => entry.status === 'completed') : undefined;
  const filtered = filterEntries(scoped, filters.filters, bedId);
  const daily = filtered.filter((entry) => entry.date === day);
  const record = shownState.kind === 'recorded' ? shownState.record : undefined;
  const previous = steppedRecords
    .filter((item) => (record ? compareRecords(item, record) < 0 : item.date <= day))
    .at(-1);
  const next = steppedRecords.find((item) => (record ? compareRecords(item, record) > 0 : item.date > day));
  const activity = shownState.kind === 'empty' ? undefined : shownState.activity;
  const entry = daily.find((entry) =>
    record ? entry.record?.id === record.id : activity && entry.activity?.id === activity.id,
  );
  const recordTitle = record && recordWords(record, { t, locale }).title;
  const layout = shownScene(shownState);
  return {
    filters,
    harvest,
    filtered,
    daily,
    title: entry?.title ?? recordTitle ?? activity?.title ?? '',
    history: { first, start: first ? historyMarker(first.date, t, locale) : undefined },
    adjacent: { previous, next },
    selection: { entry, outcomeShown: !!record?.plantOutcome },
    beds: { choices, bedId },
    manageable: !!(record || (shownState.kind === 'planned' && (activity?.status === 'planned' || layout))),
  };
}

// The garden's records that the calendar steps through, of the bed when it shows one, in their order.
function calendarRecords(records: CalendarPanelSource['records'], bedId: CalendarPanelSource['bedId']) {
  return records
    .filter(
      (record) =>
        !record.deleted &&
        !record.layoutOnly &&
        record.status !== 'planned' &&
        (!bedId || !record.bedId || record.bedId === bedId),
    )
    .sort(compareRecords);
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
