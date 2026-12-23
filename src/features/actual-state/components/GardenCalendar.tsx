import { useEffect, useMemo, useRef } from 'react';
import type { ReactNode } from 'react';

import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import { recordWords } from '@/domain/records/composterChange';
import { compareRecords } from '@/domain/records/records';
import { useCalendarFilters } from '@/features/actual-state/hooks/useCalendarFilters';
import type { CalendarFilterValues } from '@/features/actual-state/hooks/useCalendarFilters';
import type {
  CalendarNavigation,
  CalendarPanel,
  CalendarPanelSource,
  CalendarPanelState,
  HistoryStart,
} from '@/features/actual-state/types/gardenCalendar';
import { shownScene } from '@/features/actual-state/utils/shownState';
import { HarvestAgenda } from '@/features/calendar/components/HarvestAgenda';
import { useHarvestCalendar } from '@/features/calendar/hooks/useHarvestCalendar';
import { useSignedInUser } from '@/shared/account/SessionProvider';
import { useFocusKept } from '@/shared/hooks/useFocusKept';
import { useToday } from '@/shared/hooks/useToday';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';
import { scrollPanelTop } from '@/shared/ui/scrollPanelTop';
import { formatDay, monthOf } from '@/shared/units/days';

import { CalendarAgenda } from './CalendarAgenda';
import { CalendarDaySection } from './CalendarDaySection';
import { CalendarPanelActions } from './CalendarPanelActions';
import { CalendarVersionCard } from './CalendarVersionCard';

export const calendarPanelId = 'timeline-calendar';
export const calendarButtonId = 'garden-calendar-button';

type Props = {
  source: CalendarPanelSource;
  status: CalendarPanelState;
  navigation: CalendarNavigation;
  panel: CalendarPanel;
  /** The actions on the record or activity shown. */
  selectionActions?: ReactNode;
  /** A form open in the panel, shown instead of the calendar. */
  form?: ReactNode;
};

export function GardenCalendar({ source, status, navigation, panel, selectionActions, form }: Props) {
  const { t, locale } = useI18n();
  const filters = useCalendarFilters();
  const { shownState, entries, records, garden, bedId } = source;
  const userId = useSignedInUser().id;
  const { visible, busy, refreshing, historyReady } = status;
  const content = useRef<HTMLDivElement>(null);
  useFocusKept(content, busy);
  const hasForm = !!form;
  const today = useToday();
  const day = shownState.date;
  const gardens = [garden];
  const harvestBedId = bedId ?? filters.filters.bed;
  const harvest = useHarvestCalendar({
    userId,
    visible: visible && !hasForm && !refreshing,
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
  useEffect(() => {
    if (hasForm) scrollPanelTop(content.current);
  }, [hasForm]);
  const bedChoices = new Map(
    entries.flatMap((entry) => (entry.bedId && entry.bedName ? [[entry.bedId, entry.bedName] as const] : [])),
  );
  for (const location of harvest.beds.values()) bedChoices.set(location.id, location.name);
  const scoped = bedId ? entries.filter((entry) => !entry.bedId || entry.bedId === bedId) : entries;
  const firstActivity = historyReady ? scoped.find((entry) => entry.status === 'completed') : undefined;
  const historyStart = firstActivity ? historyMarker(firstActivity.date, t, locale) : undefined;
  const filtered = filterEntries(scoped, filters.filters, bedId);
  const daily = filtered.filter((entry) => entry.date === day);
  const record = shownState.kind === 'recorded' ? shownState.record : undefined;
  const previous = steppedRecords
    .filter((item) => (record ? compareRecords(item, record) < 0 : item.date <= day))
    .at(-1);
  const next = steppedRecords.find((item) => (record ? compareRecords(item, record) > 0 : item.date > day));
  const activity = shownState.kind === 'empty' ? undefined : shownState.activity;
  const selectedEntry = daily.find((entry) =>
    record ? entry.record?.id === record.id : activity && entry.activity?.id === activity.id,
  );
  const recordTitle = record && recordWords(record, { t, locale }).title;
  const selectionTitle = selectedEntry?.title ?? recordTitle ?? activity?.title ?? '';
  const layout = shownScene(shownState);
  const showActions =
    selectionActions && (record || (shownState.kind === 'planned' && (activity?.status === 'planned' || layout)));

  return (
    <EditorSidebar
      id={calendarPanelId}
      title={t('calendar.title')}
      focusTarget={calendarButtonId}
      onClose={panel.onClose}
      header={
        !form && (
          <CalendarPanelActions
            refreshing={refreshing}
            onRefresh={panel.onRefresh}
            onFullCalendar={panel.onFullCalendar}
          />
        )
      }
    >
      {/* Held so that a form put in place of the calendar starts at the top of the panel. */}
      <div ref={content} className="space-y-4">
        {form ?? (
          <>
            <CalendarVersionCard
              shownState={shownState}
              title={selectionTitle}
              history={{ first: firstActivity, start: historyStart }}
              status={status}
              navigation={navigation}
            />
            <CalendarDaySection
              day={day}
              entries={filtered}
              marker={historyStart}
              adjacent={{ previous, next }}
              status={status}
              navigation={navigation}
            />
            <CalendarAgenda
              day={day}
              entries={daily}
              selection={{ entry: selectedEntry, outcomeShown: !!record?.plantOutcome }}
              filters={filters}
              beds={{ choices: bedChoices, bedId }}
              busy={busy}
              onEntry={navigation.onEntry}
            />
            <HarvestAgenda harvest={harvest} />
            {showActions && (
              <section
                aria-label={t('workspace.manageVersion')}
                className="space-y-2 border-t border-stone-200 pt-3 dark:border-stone-800"
              >
                <h3 className="text-sm font-semibold">{t('workspace.manageVersion')}</h3>
                {selectionActions}
              </section>
            )}
          </>
        )}
      </div>
    </EditorSidebar>
  );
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
