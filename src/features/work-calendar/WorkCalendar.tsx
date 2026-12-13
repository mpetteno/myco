import { useEffect, useMemo, useRef, useState } from 'react';

import { usePhoneLayout } from '../../shared/hooks/usePhoneLayout';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { FilterSheet } from '../../shared/ui/FilterSheet';
import { SelectField } from '../../shared/ui/SelectField';
import { Sheet } from '../../shared/ui/Sheet';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import type { GardenSummary, SavedGarden } from '../gardens/gardenDocument';
import { storageErrorText } from '../gardens/gardenErrors';
import { listGardens } from '../gardens/gardenRepository';
import { dayKey, parseDay } from '../history/gardenHistory';
import { calendarActivityTitle } from './activityTitle';
import { HarvestAgenda } from './HarvestAgenda';
import { taskError } from './taskRepository';
import { TaskWorkPreview } from './TaskWorkFields';
import { useCalendarToday, useHarvestCalendar } from './useHarvestCalendar';
import { combineWork, filterWork, activityTypes } from './workModel';
import type { GardenTask, WorkEntry, WorkEvent } from './workModel';
import { WorkMonthGrid } from './WorkMonthGrid';

type CalendarFilters = { scope: string; selected: string[]; bed: string; status: string; activity: string };

type Data = { tasks: GardenTask[]; events: WorkEvent[]; loaded?: boolean };
export type TimelineWorkCalendar = {
  revision: number;
  load: (gardenIds: string[]) => Promise<Data>;
  initialDay?: string;
  onEntry: (entry: WorkEntry) => Promise<void>;
  onPlan: (day: string, title?: string) => void;
};

export function WorkCalendar({
  garden,
  userId,
  visible,
  planRequest,
  onOpenSync,
  timeline,
}: {
  garden: SavedGarden;
  userId?: string;
  visible: boolean;
  planRequest?: { title: string; revision: number };
  onOpenSync?: () => void;
  timeline: TimelineWorkCalendar;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const phone = usePhoneLayout();
  const statusLabel = (status: WorkEntry['status']) =>
    t(status === 'planned' ? 'calendar.statusPlanned' : `timeline.${status}`);
  const [scope, setScope] = useState('current'),
    [selected, setSelected] = useState<string[]>([garden.id]);
  const [gardens, setGardens] = useState<GardenSummary[]>([garden]);
  const [bed, setBed] = useState(''),
    [status, setStatus] = useState(''),
    [activity, setActivity] = useState('');
  const [month, setMonth] = useState(() => (timeline.initialDay ?? dayKey()).slice(0, 7)),
    [day, setDay] = useState(''),
    [allDates, setAllDates] = useState(true);
  const today = useCalendarToday(visible);
  const [refresh, setRefresh] = useState(0),
    [data, setData] = useState<Data>({ tasks: [], events: [] });
  const [loading, setLoading] = useState(false),
    [error, setError] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filterDraft, setFilterDraft] = useState<CalendarFilters>();
  const [toolsOpen, setToolsOpen] = useState(false);
  const [opening, setOpening] = useState(false);
  const generation = useRef(0),
    openingBusy = useRef(false),
    alive = useRef(true);
  const lastPlanRequest = useRef<number>(0);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const ids = scope === 'all' ? gardens.map((item) => item.id) : scope === 'selected' ? selected : [garden.id];
  const scopedGardens = useMemo(
    () =>
      gardens.filter(
        (item) => scope === 'all' || (scope === 'selected' ? selected.includes(item.id) : item.id === garden.id),
      ),
    [gardens, scope, selected, garden.id],
  );
  const selectedKey = selected.join(',');
  useEffect(() => {
    if (!visible || !planRequest || planRequest.revision === lastPlanRequest.current || !data.loaded || loading) return;
    lastPlanRequest.current = planRequest.revision;
    timeline.onPlan(day || today, planRequest.title);
  }, [visible, planRequest, loading, data.loaded]);
  useEffect(() => {
    if (!visible) return;
    const token = ++generation.current;
    let active = true;
    setLoading(true);
    setError('');
    setData({ tasks: [], events: [] });
    void (async () => {
      try {
        const available = await listGardens();
        const chosen =
          scope === 'all'
            ? available.map((item) => item.id)
            : scope === 'selected'
              ? selectedKey.split(',').filter(Boolean)
              : [garden.id];
        if (chosen.some((id) => !available.some((item) => item.id === id))) throw Error(t('calendar.selectionStale'));
        const result = await timeline.load(chosen);
        if (active && token === generation.current) {
          setGardens(available);
          setData({ ...result, loaded: true });
        }
      } catch (problem) {
        if (active && token === generation.current) setError(storageErrorText(taskError(problem), t));
      } finally {
        if (active && token === generation.current) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [garden.id, scope, selectedKey, refresh, visible, timeline.revision]);
  const entries = combineWork(data.tasks, data.events, today, (task, stored) =>
    calendarActivityTitle(task, stored, t, display.plant),
  );
  const baseFilters = { gardenIds: ids, bed, status, activity, month, day: '', allDates: true };
  const filtered = filterWork(entries, { ...baseFilters, day, allDates }).sort((a, b) => b.date.localeCompare(a.date));
  const calendarEntries = filterWork(entries, baseFilters);
  const harvest = useHarvestCalendar({
    userId,
    visible: visible && !loading && !!data.loaded,
    gardens: scopedGardens,
    events: data.events,
    month,
    day,
    today,
    bedKey: bed,
  });
  const bedChoices = new Map(
    entries
      .filter((entry) => entry.bedId && ids.includes(entry.gardenId))
      .map((entry) => [
        `${entry.gardenId}:${entry.bedId}`,
        {
          gardenId: entry.gardenId,
          name: entry.bedName ?? garden.beds.find((item) => item.id === entry.bedId)?.name ?? t('calendar.recordedBed'),
        },
      ]),
  );
  for (const [key, location] of harvest.beds) bedChoices.set(key, location);
  const gardenName = (id: string) =>
    id === garden.id ? garden.name : (gardens.find((item) => item.id === id)?.name ?? t('calendar.missingGarden'));
  async function history(entry: WorkEntry) {
    if (openingBusy.current) return;
    openingBusy.current = true;
    setOpening(true);
    setError('');
    try {
      await timeline.onEntry(entry);
    } catch (problem) {
      if (alive.current) setError(storageErrorText(taskError(problem), t));
    } finally {
      openingBusy.current = false;
      if (alive.current) setOpening(false);
    }
  }
  const disabled = opening;
  const planning = (
    <Button
      disabled={loading || opening}
      onClick={() => {
        setToolsOpen(false);
        timeline.onPlan(day || today);
      }}
    >
      {t('calendar.plan')}
    </Button>
  );
  const currentFilters = { scope, selected, bed, status, activity };
  const filterValues = filterDraft ?? currentFilters;
  const filterCount = Number(scope !== 'current') + Number(!!bed) + Number(!!status) + Number(!!activity);
  function applyFilters(values: CalendarFilters) {
    setScope(values.scope);
    setSelected(values.selected);
    setBed(values.bed);
    setActivity(values.activity);
    if (values.status !== status) {
      setStatus(values.status);
      if (!userId) setDay('');
      if ((!userId || !day) && values.status === 'overdue') setAllDates(true);
    }
  }
  function changeFilters(change: Partial<CalendarFilters>) {
    if (filterDraft) setFilterDraft({ ...filterDraft, ...change });
    else applyFilters({ ...currentFilters, ...change });
  }
  const filters = (
    <div className={`grid gap-3 ${phone ? '' : 'sm:grid-cols-2 lg:grid-cols-4'}`}>
      <SelectField
        id="work-gardens"
        label={t('workspace.gardens')}
        value={filterValues.scope}
        onChange={(event) => changeFilters({ scope: event.target.value, bed: '' })}
      >
        <option value="current">{t('calendar.currentGarden')}</option>
        <option value="selected">{t('calendar.selectedGardens')}</option>
        <option value="all">{t('calendar.allGardens')}</option>
      </SelectField>
      <SelectField
        id="work-bed"
        label={t('record.bedLabel')}
        value={filterValues.bed}
        onChange={(event) => changeFilters({ bed: event.target.value })}
      >
        <option value="">{t('calendar.allBeds')}</option>
        {filterValues.bed && !bedChoices.has(filterValues.bed) && (
          <option value={filterValues.bed}>{t('editor.bed')}</option>
        )}
        {[...bedChoices].map(([key, location]) => (
          <option key={key} value={key}>
            {gardenName(location.gardenId)} · {location.name}
          </option>
        ))}
      </SelectField>
      <SelectField
        id="work-status"
        label={t('calendar.status')}
        value={filterValues.status}
        onChange={(event) => changeFilters({ status: event.target.value })}
      >
        <option value="">{t('calendar.activeStatuses')}</option>
        {(['planned', 'overdue', 'completed', 'cancelled'] as const).map((value) => (
          <option key={value} value={value}>
            {statusLabel(value)}
          </option>
        ))}
      </SelectField>
      <SelectField
        id="work-type"
        label={t('timeline.type')}
        value={filterValues.activity}
        onChange={(event) => changeFilters({ activity: event.target.value })}
      >
        <option value="">{t('calendar.allActivities')}</option>
        {activityTypes.map((type) => (
          <option key={type} value={type}>
            {t(`timeline.${type}`)}
          </option>
        ))}
      </SelectField>
    </div>
  );
  const gardenSelection = filterValues.scope === 'selected' && (
    <fieldset className="flex flex-wrap gap-3 rounded-lg border border-stone-200 p-3 dark:border-stone-700">
      <legend className="text-sm font-medium">{t('calendar.chooseGardens')}</legend>
      {gardens.map((item) => (
        <label key={item.id} className="flex min-h-11 min-w-0 items-center gap-2 text-sm">
          <input
            className="shrink-0"
            type="checkbox"
            checked={filterValues.selected.includes(item.id)}
            onChange={(event) =>
              changeFilters({
                selected: event.target.checked
                  ? [...filterValues.selected, item.id]
                  : filterValues.selected.filter((id) => id !== item.id),
                bed: '',
              })
            }
          />
          <span className="min-w-0 break-words">{item.name}</span>
        </label>
      ))}
    </fieldset>
  );
  const refreshWork = () => setRefresh((value) => value + 1);
  const refreshControls = (
    <div className="flex w-full gap-2 sm:w-auto sm:[&>button]:w-auto">
      <Button type="button" variant="secondary" onClick={refreshWork} disabled={loading || disabled}>
        {t('timeline.refresh')}
      </Button>
      {onOpenSync && (
        <Button type="button" variant="secondary" onClick={onOpenSync}>
          {t('calendarSync.title')}
        </Button>
      )}
    </div>
  );
  const rangeLabel = day
    ? parseDay(day)!.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    : allDates
      ? t('calendar.allDates')
      : parseDay(`${month}-01`)!.toLocaleDateString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return (
    <div className="space-y-4">
      {!phone && (
        <section className="space-y-3 border-b border-stone-200 pb-4 dark:border-stone-800">
          <div className="flex flex-wrap items-center gap-2 sm:[&>button]:w-auto">
            <div className="min-w-0 flex-1 sm:flex-none">{planning}</div>
            <Button
              type="button"
              variant="secondary"
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen(!filtersOpen)}
            >
              {t('workspace.filters')}
            </Button>
            {refreshControls}
          </div>
          {filtersOpen && filters}
        </section>
      )}
      {!phone && filtersOpen && gardenSelection}
      {phone && (
        <section aria-label={t('calendar.commands')} className="space-y-3">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              width="auto"
              aria-haspopup="dialog"
              onClick={() => setFilterDraft(currentFilters)}
            >
              {filterCount ? t('phone.activeFilters', { count: filterCount }) : t('workspace.filters')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              width="auto"
              aria-haspopup="dialog"
              onClick={() => setToolsOpen(true)}
            >
              {t('phone.tools')}
            </Button>
          </div>
        </section>
      )}
      {phone && filterDraft && (
        <FilterSheet
          onClear={() => setFilterDraft({ scope: 'current', selected: [garden.id], bed: '', status: '', activity: '' })}
          onClose={() => setFilterDraft(undefined)}
          onApply={() => {
            applyFilters(filterDraft);
            setFilterDraft(undefined);
          }}
        >
          {filters}
          {gardenSelection}
        </FilterSheet>
      )}
      {phone && toolsOpen && (
        <Sheet title={t('phone.tools')} onClose={() => setToolsOpen(false)}>
          <div className="space-y-3">
            {planning}
            <Button
              type="button"
              variant="secondary"
              disabled={loading || disabled}
              onClick={() => {
                setToolsOpen(false);
                refreshWork();
              }}
            >
              {t('calendar.refreshWork')}
            </Button>
            {onOpenSync && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setToolsOpen(false);
                  onOpenSync();
                }}
              >
                {t('calendarSync.title')}
              </Button>
            )}
          </div>
        </Sheet>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      {loading && (
        <p role="status" className="text-sm">
          {t('calendar.loading')}
        </p>
      )}
      {!ids.length && <p className="text-sm">{t('calendar.chooseAtLeastOne')}</p>}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(19rem,2fr)_minmax(0,3fr)]">
        <WorkMonthGrid
          month={month}
          day={day}
          entries={calendarEntries}
          harvestCounts={userId ? harvest.counts : undefined}
          onMonth={(value) => {
            setMonth(value);
            setDay('');
            setAllDates(false);
          }}
          onDay={(value) => {
            setDay(value);
            setMonth(value.slice(0, 7));
            setAllDates(false);
          }}
          onToday={() => {
            setMonth(today.slice(0, 7));
            setDay(today);
            setAllDates(false);
          }}
        />
        <section aria-label={t('calendar.agenda')} className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="mr-auto min-w-0">
              <h2 className="font-semibold">{t('calendar.activities')}</h2>
              <p className="text-xs text-stone-500">
                {rangeLabel} ·{' '}
                {t(filtered.length === 1 ? 'calendar.activityCount' : 'calendar.activitiesCount', {
                  count: filtered.length.toLocaleString(locale),
                })}
              </p>
            </div>
            <button
              type="button"
              className="min-h-11 cursor-pointer rounded-lg px-2 text-xs font-medium underline"
              aria-pressed={!day && !allDates}
              onClick={() => {
                setDay('');
                setAllDates(false);
              }}
            >
              {t('calendar.wholeMonth')}
            </button>
            <button
              type="button"
              className="min-h-11 cursor-pointer rounded-lg px-2 text-xs font-medium underline"
              aria-pressed={allDates}
              onClick={() => {
                setDay('');
                setAllDates(true);
              }}
            >
              {t('calendar.allDates')}
            </button>
          </div>
          {userId && <HarvestAgenda harvest={harvest} showGarden={scopedGardens.length > 1} />}
          {!loading && !error && !filtered.length && <p className="text-sm">{t('calendar.noMatching')}</p>}
          <ul className="space-y-3">
            {filtered.map((entry) => (
              <li
                key={entry.id}
                className="min-w-0 space-y-2 rounded-xl border border-stone-200 bg-white p-3 text-sm dark:border-stone-700 dark:bg-stone-900"
              >
                <h3 className="font-semibold break-words">{entry.title}</h3>
                <p
                  className={`font-medium ${entry.status === 'overdue' ? 'text-red-700 dark:text-red-300' : entry.status === 'completed' ? 'text-green-800 dark:text-green-300' : entry.status === 'planned' ? 'text-amber-800 dark:text-amber-300' : 'text-stone-500'}`}
                >
                  {statusLabel(entry.status)} · {entry.date} · {t(`timeline.${entry.activityType}`)}
                  {(entry.event?.eventVersion ?? 1) > 1 && ` · ${t('calendar.corrected')}`}
                </p>
                <p className="break-words">
                  {gardenName(entry.gardenId)} ·{' '}
                  {entry.bedName ?? (entry.bedId ? t('calendar.recordedBed') : t('timeline.whole'))}
                  {entry.task?.areaNumber && ` · ${t('editor.areaNumber', { number: entry.task.areaNumber })}`}
                </p>
                {entry.status === 'completed' && entry.plannedDate && (
                  <p className="text-xs text-stone-500">{t('calendar.plannedFor', { date: entry.plannedDate })}</p>
                )}
                {entry.notes && <p className="break-words whitespace-pre-wrap">{entry.notes}</p>}
                {entry.task && <TaskWorkPreview work={entry.task} />}
                {entry.historyRemoved && !loading && (
                  <p className="text-xs text-stone-500">{t('calendar.removedHistory')}</p>
                )}
                {(entry.event || (entry.task && !entry.historyRemoved)) && (
                  <Button variant="secondary" disabled={disabled} onClick={() => void history(entry)}>
                    {t(entry.event ? 'calendar.openHistory' : 'calendar.openActivity')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
