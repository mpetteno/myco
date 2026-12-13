import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { usePhoneLayout } from '../../shared/hooks/usePhoneLayout';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { EditorSidebar } from '../../shared/ui/EditorSidebar';
import { FilterSheet } from '../../shared/ui/FilterSheet';
import { SelectField } from '../../shared/ui/SelectField';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import type { GardenSummary } from '../gardens/gardenDocument';
import { compareEvents, parseDay } from '../history/gardenHistory';
import { isSeedbedOnlyActivity } from '../seedbed/recordedSeedbed';
import { calendarActivityTitle } from '../work-calendar/activityTitle';
import { HarvestAgenda } from '../work-calendar/HarvestAgenda';
import { TaskWorkPreview } from '../work-calendar/TaskWorkFields';
import { useCalendarToday, useHarvestCalendar } from '../work-calendar/useHarvestCalendar';
import { activityTypes } from '../work-calendar/workModel';
import type { WorkEntry, WorkEvent } from '../work-calendar/workModel';
import { WorkMonthGrid } from '../work-calendar/WorkMonthGrid';
import { inspectionDocument } from './gardenTimeline';
import type { GardenInspection } from './gardenTimeline';
import { PlantOutcomeDetails } from './PlantStatistics';

export const calendarPanelId = 'timeline-calendar';
export const calendarButtonId = 'garden-calendar-button';
const emptyFilters = { status: '', activity: '', bed: '' };

type Props = {
  inspection: GardenInspection;
  entries: WorkEntry[];
  events: WorkEvent[];
  garden: GardenSummary;
  userId: string;
  visible: boolean;
  busy: boolean;
  refreshing: boolean;
  historyReady: boolean;
  reading?: boolean;
  bedId?: string;
  onDay: (date: string) => void;
  onToday: () => void;
  onBackToDay?: () => void;
  onRefresh: () => void;
  onEntry: (entry: WorkEntry) => void;
  onRecord: (event: WorkEvent) => void;
  onClose: () => void;
  onFullCalendar?: () => void;
  selectionActions?: ReactNode;
  form?: ReactNode;
};

export function GardenCalendar({
  inspection,
  entries,
  events,
  garden,
  userId,
  visible,
  busy,
  refreshing,
  historyReady,
  onDay,
  onToday,
  onBackToDay,
  onRefresh,
  onEntry,
  onRecord,
  onClose,
  onFullCalendar,
  selectionActions,
  form,
  reading = false,
  bedId,
}: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const phone = usePhoneLayout();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState(emptyFilters);
  const [staged, setStaged] = useState<typeof emptyFilters>();
  const { status, activity, bed } = filters;
  const scroll = useRef<HTMLDivElement>(null);
  const versionHeading = useRef<HTMLHeadingElement>(null);
  const hasForm = !!form;
  const today = useCalendarToday(visible);
  const day = inspection.date;
  const gardens = useMemo(() => [garden], [garden]);
  const month = day.slice(0, 7);
  const harvestBedId = bedId ?? bed;
  const harvest = useHarvestCalendar({
    userId,
    visible: visible && !hasForm && !refreshing,
    gardens,
    events,
    month,
    day,
    today,
    showMonth: false,
    bedKey: harvestBedId ? `${garden.id}:${harvestBedId}` : undefined,
  });
  useEffect(() => {
    if (hasForm) scroll.current?.scrollTo?.(0, 0);
  }, [hasForm]);

  const button =
    'min-h-11 min-w-11 shrink-0 cursor-pointer rounded-lg border border-stone-300 px-2 text-sm focus-visible:outline-2 focus-visible:outline-green-600 disabled:opacity-40 dark:border-stone-700';
  const bedChoices = new Map(
    entries.flatMap((entry) => (entry.bedId && entry.bedName ? [[entry.bedId, entry.bedName] as const] : [])),
  );
  for (const location of harvest.beds.values()) bedChoices.set(location.id, location.name);
  const scoped = bedId ? entries.filter((entry) => !entry.bedId || entry.bedId === bedId) : entries;
  const firstActivity = historyReady ? scoped.find((entry) => entry.status === 'completed') : undefined;
  const historyStart = firstActivity
    ? {
        date: firstActivity.date,
        label: t('workspace.activityHistoryStart', {
          date:
            parseDay(firstActivity.date)?.toLocaleDateString(locale, { dateStyle: 'medium', timeZone: 'UTC' }) ??
            firstActivity.date,
        }),
        symbol: '⚑',
      }
    : undefined;
  const filtered = scoped.filter(
    (entry) =>
      (!status || entry.status === status) &&
      (!activity || entry.activityType === activity) &&
      (!bed || !!bedId || entry.bedId === bed),
  );
  const daily = filtered.filter((entry) => entry.date === day);
  const agendaDate = parseDay(day)?.toLocaleDateString(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const record = inspection.kind === 'recorded' ? inspection.event : undefined;
  const records = useMemo(
    () =>
      events
        .filter(
          (event) =>
            !event.deleted &&
            !event.layoutOnly &&
            event.status !== 'planned' &&
            (!bedId || !event.bedId || event.bedId === bedId),
        )
        .sort(compareEvents),
    [events, bedId],
  );
  const previous = records.filter((event) => (record ? compareEvents(event, record) < 0 : event.date <= day)).at(-1);
  const next = records.find((event) => (record ? compareEvents(event, record) > 0 : event.date > day));
  const task = inspection.kind === 'empty' ? undefined : inspection.task;
  const selectedEntry = daily.find((entry) =>
    record ? entry.event?.id === record.id : task && entry.task?.id === task.id,
  );
  const selectionTitle =
    selectedEntry?.title ?? calendarActivityTitle(task, record?.title ?? task?.title ?? '', t, display.plant);
  const versionLabel = record
    ? t('workspace.effective', { date: record.date })
    : inspection.kind === 'seedbed'
      ? t('draftHistory.seedbedWork')
      : task?.status === 'planned'
        ? t('timeline.planned', { date: inspection.date })
        : task && t(`timeline.${task.status}`);
  const layout = inspectionDocument(inspection);
  const hasVersion =
    !!layout ||
    inspection.kind === 'seedbed' ||
    (inspection.kind === 'planned' &&
      inspection.task.activityType === 'seedbed_sowing' &&
      !!inspection.task.seedbedPlan?.length);
  const showActions =
    selectionActions && (record || (inspection.kind === 'planned' && (task?.status === 'planned' || layout)));
  const filterCount = Number(!!status) + Number(!!activity) + Number(!bedId && !!bed);
  const fields = (values: typeof emptyFilters, update: (next: typeof emptyFilters) => void) => (
    <>
      <SelectField
        id="timeline-status"
        label={t('workspace.activityStatus')}
        value={values.status}
        onChange={(event) => update({ ...values, status: event.target.value })}
      >
        <option value="">{t('workspace.allStatuses')}</option>
        {(['planned', 'overdue', 'completed', 'cancelled'] as const).map((value) => (
          <option key={value} value={value}>
            {t(value === 'planned' ? 'workspace.plannedStatus' : `timeline.${value}`)}
          </option>
        ))}
      </SelectField>
      <SelectField
        id="timeline-activity"
        label={t('timeline.type')}
        value={values.activity}
        onChange={(event) => update({ ...values, activity: event.target.value })}
      >
        <option value="">{t('workspace.allActivities')}</option>
        {activityTypes.map((value) => (
          <option value={value} key={value}>
            {t(`timeline.${value}`)}
          </option>
        ))}
      </SelectField>
      {!bedId && (bedChoices.size > 0 || values.bed) && (
        <div className="col-span-2">
          <SelectField
            id="timeline-bed"
            label={t('editor.bed')}
            value={values.bed}
            onChange={(event) => update({ ...values, bed: event.target.value })}
          >
            <option value="">{t('workspace.allBeds')}</option>
            {values.bed && !bedChoices.has(values.bed) && <option value={values.bed}>{t('editor.bed')}</option>}
            {[...bedChoices].map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </SelectField>
        </div>
      )}
    </>
  );

  return (
    <EditorSidebar
      open
      phoneFull
      id={calendarPanelId}
      title={t('timeline.calendar')}
      focusTarget={calendarButtonId}
      onClose={onClose}
      bodyRef={scroll}
      actions={
        !form && (
          <>
            <button
              type="button"
              className={button}
              aria-label={t('timeline.refresh')}
              title={t('timeline.refresh')}
              disabled={refreshing}
              onClick={onRefresh}
            >
              ↻
            </button>
            {onFullCalendar && (
              <button
                type="button"
                className={button}
                aria-label={t('workspace.openFullCalendar')}
                title={t('workspace.openFullCalendar')}
                onClick={onFullCalendar}
              >
                ⤢
              </button>
            )}
          </>
        )
      }
    >
      {form ?? (
        <>
          <section
            aria-label={t('workspace.versionActions')}
            className="space-y-1 rounded-xl border border-green-200 bg-green-50 p-3 dark:border-green-800 dark:bg-green-950"
          >
            <h3 ref={versionHeading} tabIndex={-1} className="text-xs font-semibold text-green-900 dark:text-green-200">
              {t('workspace.versionActions')}
            </h3>
            <div aria-live="polite" className="space-y-1">
              {reading ? (
                <p className="text-sm">{t('workspace.readingVersion')}</p>
              ) : record || task ? (
                <>
                  <p className="text-sm font-semibold break-words">
                    {record?.layoutOnly ? t('workspace.layoutCheckpoint') : selectionTitle}
                  </p>
                  <p className="text-xs">
                    {versionLabel}
                    {inspection.kind === 'planned' &&
                      ` · ${t('workspace.versionScope', { name: inspection.task.bedName ?? t('timeline.whole') })}`}
                    {inspection.kind === 'planned' &&
                      inspection.task.areaNumber &&
                      ` · ${t('editor.areaNumber', { number: inspection.task.areaNumber })}`}
                  </p>
                  {record?.plantOutcome && <PlantOutcomeDetails outcome={record.plantOutcome} notes={record.notes} />}
                  {!hasVersion && <p className="text-xs">{t('workspace.activityNoVersion')}</p>}
                </>
              ) : (
                <p className="text-sm">{t(historyReady ? 'workspace.noState' : 'workspace.versionUnavailable')}</p>
              )}
            </div>
            {onBackToDay && (
              <Button
                type="button"
                width="auto"
                disabled={busy}
                onClick={() => {
                  versionHeading.current?.focus();
                  onBackToDay();
                }}
              >
                {t('workspace.backToDay')}
              </Button>
            )}
            <div className="grid grid-cols-2 items-stretch gap-2 pt-2">
              {firstActivity && historyStart ? (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  title={historyStart.label}
                  onClick={() => (firstActivity.event ? onRecord(firstActivity.event) : onDay(historyStart.date))}
                >
                  {t('workspace.historyStart')}
                </Button>
              ) : (
                <p className="self-center text-xs text-stone-600 dark:text-stone-400">
                  {historyReady && t('workspace.noActivityHistory')}
                </p>
              )}
              <Button type="button" variant="secondary" disabled={busy} onClick={onToday}>
                {t('workspace.backToToday')}
              </Button>
            </div>
          </section>
          <section aria-label={t('timeline.date')} className="space-y-2">
            <div className="flex items-center gap-1">
              <label className="min-w-0 flex-1">
                <span className="sr-only">{t('timeline.date')}</span>
                <input
                  aria-label={t('timeline.date')}
                  type="date"
                  min="0001-01-01"
                  max="9999-12-31"
                  value={day}
                  disabled={busy}
                  onChange={(event) => onDay(event.target.value)}
                  className="min-h-11 w-full min-w-0 rounded-lg border border-stone-300 bg-white px-2 text-sm dark:border-stone-700 dark:bg-stone-950 dark:[color-scheme:dark]"
                />
              </label>
            </div>
            <WorkMonthGrid
              compact
              showToday={false}
              month={month}
              day={day}
              entries={filtered}
              disabled={busy || !historyReady}
              dayMarker={historyStart}
              recordNavigation={{
                previous: previous && (() => onRecord(previous)),
                next: next && (() => onRecord(next)),
              }}
              onDay={onDay}
              onToday={onToday}
            />
          </section>
          <section
            aria-label={t('workspace.agenda')}
            className="space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-3 dark:border-stone-700 dark:bg-stone-950"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base font-semibold">{t('workspace.agenda')}</h3>
                <p className="text-xs text-stone-600 dark:text-stone-400">{agendaDate}</p>
              </div>
              <button
                type="button"
                className={button}
                aria-haspopup={phone ? 'dialog' : undefined}
                aria-expanded={phone ? undefined : filtersOpen}
                onClick={() => (phone ? setStaged(filters) : setFiltersOpen(!filtersOpen))}
              >
                {phone && filterCount ? t('phone.activeFilters', { count: filterCount }) : t('workspace.filters')}
              </button>
            </div>
            {!phone && filtersOpen && <div className="grid grid-cols-2 gap-2">{fields(filters, setFilters)}</div>}
            {phone && staged && (
              <FilterSheet
                onClose={() => setStaged(undefined)}
                onClear={() => setStaged(emptyFilters)}
                onApply={() => {
                  setFilters(staged);
                  setStaged(undefined);
                }}
              >
                {fields(staged, setStaged)}
              </FilterSheet>
            )}
            {daily.length ? (
              <ol className="space-y-2">
                {daily.map((entry) => {
                  const selected = entry === selectedEntry;
                  const tone = {
                    completed: 'bg-green-100 text-green-950 dark:bg-green-900 dark:text-green-100',
                    planned: 'bg-amber-100 text-amber-950 dark:bg-amber-900 dark:text-amber-100',
                    overdue: 'bg-red-100 text-red-950 dark:bg-red-900 dark:text-red-100',
                    cancelled: 'bg-stone-200 text-stone-900 dark:bg-stone-700 dark:text-stone-100',
                  }[entry.status];
                  return (
                    <li
                      key={entry.id}
                      className={`space-y-2 rounded-lg border border-s-4 p-2 ${
                        selected
                          ? 'border-green-600 bg-green-50 dark:border-green-500 dark:bg-green-950'
                          : 'border-stone-200 bg-white dark:border-stone-700 dark:bg-stone-900'
                      }`}
                    >
                      <button
                        type="button"
                        className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded p-1 text-start text-sm hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-green-600 disabled:opacity-50 dark:hover:bg-stone-800"
                        aria-current={selected ? 'true' : undefined}
                        disabled={
                          busy ||
                          (entry.status === 'completed' &&
                            entry.historyRemoved &&
                            !isSeedbedOnlyActivity(entry.activityType))
                        }
                        onClick={() => onEntry(entry)}
                      >
                        <span className="min-w-0 space-y-1">
                          <strong className="block break-words">{entry.title}</strong>
                          <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs">
                            <span className={`rounded-full px-2 py-0.5 font-medium ${tone}`}>
                              {t(entry.status === 'planned' ? 'workspace.plannedStatus' : `timeline.${entry.status}`)}
                            </span>
                            <span>
                              {entry.bedName ?? (entry.bedId ? t('calendar.recordedBed') : t('timeline.whole'))}
                              {entry.task?.areaNumber &&
                                ` · ${t('editor.areaNumber', { number: entry.task.areaNumber })}`}
                            </span>
                            {selected && (
                              <span className="font-semibold text-green-800 dark:text-green-200">
                                {t('workspace.selectedActivity')}
                              </span>
                            )}
                          </span>
                        </span>
                        <span aria-hidden="true" className="shrink-0 text-lg">
                          {selected ? '✓' : '›'}
                        </span>
                      </button>
                      {entry.historyRemoved && <p className="text-xs">{t('workspace.historyRemoved')}</p>}
                      {entry.notes && !(selected && record?.plantOutcome) && (
                        <p className="text-sm break-words whitespace-pre-wrap">{entry.notes}</p>
                      )}
                      {entry.task && <TaskWorkPreview work={entry.task} />}
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="text-sm text-stone-600 dark:text-stone-400">{t('timeline.empty')}</p>
            )}
          </section>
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
    </EditorSidebar>
  );
}
