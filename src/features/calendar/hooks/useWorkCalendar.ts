/*
 * The full work calendar of a garden's workspace. It reads the list of the person's gardens and
 * one work query for each garden it covers, the copy the workspace reads for its own garden,
 * through the store: what was read stays on screen while it is read again, a read the store
 * makes on its own fails quietly while work is shown, and Refresh reads the list and the work
 * again whatever their age and keeps why it failed, for the words. The month, the agenda's
 * range and the filters change through one reducer. A plan the seasonal guidance asked for
 * waits for the work, and a failed read drops it. Entries open one at a time.
 * See docs/architecture.md, "Loaded data", and docs/activities.md.
 */

import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import type { QueryObserverResult } from '@tanstack/react-query';
import { useReducer, useState } from 'react';

import { combineWork, filterWork } from '@/domain/calendar/calendarEntries';
import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import { gardenBedKey } from '@/domain/calendar/gardenBedKey';
import type { GardenListItem, SavedGarden } from '@/domain/gardens/gardenDocument';
import type { CalendarDates, CalendarHost, WorkFilterState } from '@/features/calendar/types/workCalendar';
import {
  activeFilterCount,
  gardenFilters,
  initialWorkCalendar,
  shownDay,
  workCalendarReducer,
} from '@/features/calendar/utils/workCalendarState';
import { scopeGardenIds } from '@/features/calendar/utils/workScope';
import type { CalendarScope } from '@/features/calendar/utils/workScope';
import { gardenListKey, gardenListQuery } from '@/features/gardens/api/queries';
import { workKey, workQuery } from '@/features/records/api/queries';
import type { GardenWork } from '@/features/records/api/queries';
import { errorText } from '@/shared/errors/dataError';
import { useChanged } from '@/shared/hooks/useChanged';
import { useSave } from '@/shared/hooks/useSave';
import { useToday } from '@/shared/hooks/useToday';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { useHarvestCalendar } from './useHarvestCalendar';
import type { HarvestCalendar } from './useHarvestCalendar';
import { usePlanRequest } from './usePlanRequest';

/** The garden whose workspace opened the calendar, whether it is shown, and what it asks of the workspace. */
export type WorkCalendarScope = {
  readonly garden: SavedGarden;
  readonly visible: boolean;
  readonly host: CalendarHost;
  readonly planRequest?: { readonly title: string; readonly revision: number };
};

/** Everything the calendar draws, and what its controls do. */
export type ShownWorkCalendar = {
  readonly dates: CalendarDates;
  readonly filters: WorkFilterState;
  /** Every garden the person can open, for the choice of gardens. */
  readonly gardens: readonly GardenListItem[];
  /** The gardens the calendar covers. */
  readonly covered: readonly GardenListItem[];
  /** The filters choose no garden. */
  readonly noneChosen: boolean;
  /** Every entry of the covered gardens, whatever the filters. */
  readonly entries: readonly CalendarEntry[];
  /** The entries of the month grid: every date of the covered gardens' filtered work. */
  readonly monthEntries: readonly CalendarEntry[];
  /** The entries of the agenda's range, the latest first. */
  readonly agendaEntries: readonly CalendarEntry[];
  readonly beds: ReadonlyMap<string, { readonly gardenId: string; readonly name: string }>;
  readonly gardenName: (id: string) => string;
  readonly harvest: HarvestCalendar;
  readonly today: string;
  readonly status: {
    /** Nothing has been read yet and a read runs. */
    readonly loading: boolean;
    readonly refreshing: boolean;
    readonly opening: boolean;
    readonly error: string;
  };
  readonly open: (entry: CalendarEntry) => void;
  /** Records work as done, from its card. */
  readonly record: (entry: CalendarEntry) => void;
  readonly refresh: () => void;
  /** Opens the planner on the day shown, or today. */
  readonly plan: () => void;
  /** Adds work without a draft on the day shown, or today. */
  readonly add?: () => void;
};

// The filters that choose the gardens.
type CoveredFilters = { readonly scope: CalendarScope; readonly selectedGardenIds: readonly string[] };

export function useWorkCalendar({
  garden,
  visible,
  host: timeline,
  planRequest,
}: WorkCalendarScope): ShownWorkCalendar {
  const { t } = useI18n();
  const today = useToday();
  const [state, send] = useReducer(workCalendarReducer, undefined, () =>
    initialWorkCalendar(garden.id, timeline.initialDay ?? today),
  );
  const openedAgain = useChanged([timeline.open]) && timeline.open;
  if (openedAgain && timeline.initialDay) send({ type: 'opened', day: timeline.initialDay });
  const { month, range, filters } = state;
  const day = shownDay(range);
  const read = useCoveredWork(garden, filters, visible);
  const refresh = useRefresh(read.keys);
  const opening = useSave({
    name: 'calendar entry',
    save: ({ entry, recording }: { entry: CalendarEntry; recording: boolean }) =>
      recording ? timeline.onRecord(entry) : timeline.onEntry(entry),
  });
  const openEntry = (entry: CalendarEntry, { recording = false } = {}) => {
    refresh.clear();
    void opening.run({ entry, recording });
  };
  usePlanRequest({
    visible,
    request: planRequest,
    reading: read.reading,
    loaded: read.loaded,
    failed: read.failed,
    onPlan: (title) => timeline.onPlan(day || today, title),
  });
  const entries = combineWork(read.activities, read.records, today);
  const shown = { gardenIds: read.ids, bed: filters.bedKey, status: filters.status, activity: filters.activity, month };
  const harvest = useHarvestCalendar({
    visible: visible && read.loaded,
    gardens: read.covered,
    records: read.records,
    month,
    day,
    today,
    bedKey: filters.bedKey,
  });
  const beds = new Map(
    entries
      .filter((entry) => read.ids.includes(entry.gardenId))
      .flatMap(({ gardenId, bedId, bedName }) => {
        if (!bedId) return [];
        const name = bedName ?? garden.beds.find((item) => item.id === bedId)?.name ?? t('activity.removedBed');
        return [[gardenBedKey(gardenId, bedId), { gardenId, name }] as const];
      }),
  );
  for (const [key, location] of harvest.beds) beds.set(key, location);
  const failure = opening.failure ?? refresh.failure ?? read.failure;
  const staleText = read.gone ? t('calendar.selectionStale') : '';
  return {
    dates: {
      month,
      range,
      showMonth: (value) => send({ type: 'monthShown', month: value }),
      showDay: (value) => send({ type: 'dayShown', day: value }),
      showWholeMonth: () => send({ type: 'wholeMonthShown' }),
      showAllDates: () => send({ type: 'allDatesShown' }),
    },
    filters: {
      current: filters,
      values: state.draft ?? filters,
      count: activeFilterCount(filters),
      drafting: !!state.draft,
      change: (change) => send({ type: 'filters', sheet: { type: 'changed', change } }),
      startDraft: () => send({ type: 'filters', sheet: { type: 'started' } }),
      clearDraft: () => send({ type: 'filters', sheet: { type: 'cleared', empty: gardenFilters(garden.id) } }),
      closeDraft: () => send({ type: 'filters', sheet: { type: 'closed' } }),
      applyDraft: () => send({ type: 'filters', sheet: { type: 'applied' } }),
    },
    gardens: read.gardens,
    covered: read.covered,
    noneChosen: read.noneChosen,
    entries,
    monthEntries: filterWork(entries, { ...shown, day: '', allDates: true }),
    agendaEntries: filterWork(entries, { ...shown, day, allDates: range.kind === 'all' }).sort((a, b) =>
      b.date.localeCompare(a.date),
    ),
    beds,
    gardenName: (id) =>
      id === garden.id
        ? garden.name
        : (read.gardens.find((item) => item.id === id)?.name ?? t('calendar.missingGarden')),
    harvest,
    today,
    status: {
      loading: read.loading,
      refreshing: refresh.running,
      opening: opening.pending,
      error: failure ? errorText(failure, t) : staleText,
    },
    open: (entry) => openEntry(entry),
    record: (entry) => openEntry(entry, { recording: true }),
    refresh: () => {
      opening.clear();
      refresh.run();
    },
    plan: () => timeline.onPlan(day || today),
    add: timeline.onAdd && (() => timeline.onAdd?.(day || today)),
  };
}

// The list of gardens and the work of those the filters cover, each read through the store.
function useCoveredWork(garden: SavedGarden, filters: CoveredFilters, visible: boolean) {
  const { list, gardens, chosen, gone, ids, covered } = useCoveredGardens(garden, filters, visible);
  const work = useQueries({ queries: ids.map((id) => ({ ...workQuery(id), enabled: visible })), combine: coveredWork });
  return {
    ...work,
    gardens,
    covered,
    ids,
    noneChosen: chosen.length === 0,
    gone: gone.length > 0,
    keys: [gardenListKey, ...ids.map(workKey)],
    loaded: work.loaded && list.read,
    reading: work.reading || list.reading,
    failed: work.failed || list.failed,
    loading: (!work.loaded && work.reading) || (!list.read && list.reading),
    failure: work.failure ?? list.failure,
  };
}

// The list of gardens, and the gardens the filters choose from it. The choice is made from the
// list's data alone, so it keeps its values until the list or the filters change, as the harvest
// guidance that reads it needs (tests/unit/calendar/kept-choice.test.mjs).
function useCoveredGardens(garden: SavedGarden, filters: CoveredFilters, visible: boolean) {
  const { data, isFetching, isError, error } = useQuery({ ...gardenListQuery, enabled: visible });
  const choice = gardenChoice(data, garden, filters.scope, filters.selectedGardenIds);
  const failure = data === undefined && isError && !isFetching ? error : null;
  return { ...choice, list: { read: data !== undefined, reading: isFetching, failed: isError, failure } };
}

// The gardens chosen, those of them gone from the list, and those it covers: the list is the
// person's gardens once read, else the workspace's own. The workspace's garden is open, so it
// is never gone, even from a list read before it was made or shared.
function gardenChoice(
  listed: readonly GardenListItem[] | undefined,
  garden: SavedGarden,
  scope: CalendarScope,
  selected: readonly string[],
) {
  const gardens = listed?.some((item) => item.id === garden.id) ? listed : [...(listed ?? []), garden];
  const chosen = scopeGardenIds(scope, { all: gardens.map((item) => item.id), selected, current: garden.id });
  const gone = listed ? chosen.filter((id) => !gardens.some((item) => item.id === id)) : [];
  const ids = chosen.filter((id) => !gone.includes(id));
  return { gardens, chosen, gone, ids, covered: gardens.filter((item) => ids.includes(item.id)) };
}

// The covered gardens' work as one: their activities and records, and the state of their reads. A read
// that fails while work is shown is no failure to say: the store made it on its own.
function coveredWork(results: readonly QueryObserverResult<GardenWork>[]) {
  return {
    activities: results.flatMap((result) => result.data?.activities ?? []),
    records: results.flatMap((result) => result.data?.records ?? []),
    loaded: results.every((result) => result.data !== undefined),
    reading: results.some((result) => result.isFetching),
    failed: results.some((result) => result.isError),
    failure: results.find((result) => result.data === undefined && result.isError && !result.isFetching)?.error ?? null,
  };
}

// The calendar's Refresh: reads every key again whatever its age, and keeps why it failed.
function useRefresh(keys: readonly (readonly unknown[])[]) {
  const client = useQueryClient();
  const [running, setRunning] = useState(false);
  const [failure, setFailure] = useState<unknown>();
  return {
    running,
    failure: failure ?? null,
    clear: () => setFailure(undefined),
    run: () => {
      setRunning(true);
      setFailure(undefined);
      const reads = keys.map((queryKey) => client.refetchQueries({ queryKey, exact: true }, { throwOnError: true }));
      void Promise.all(reads).then(
        () => setRunning(false),
        (problem: unknown) => {
          setRunning(false);
          setFailure(problem);
        },
      );
    },
  };
}
