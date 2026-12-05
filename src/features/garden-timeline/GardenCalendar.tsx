import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { useScopedId } from '../../shared/ui/FieldScope';
import { SelectField } from '../../shared/ui/SelectField';
import { EditorSidebar } from '../../shared/ui/EditorSidebar';
import { WorkMonthGrid } from '../work-calendar/WorkMonthGrid';
import { HarvestAgenda } from '../work-calendar/HarvestAgenda';
import { useCalendarToday, useHarvestCalendar } from '../work-calendar/useHarvestCalendar';
import { TaskWorkPreview } from '../work-calendar/TaskWorkFields';
import { activityTypes } from '../work-calendar/workModel';
import type { WorkEntry, WorkEvent } from '../work-calendar/workModel';
import type { GardenSummary } from '../gardens/gardenDocument';
import { parseDay } from '../history/gardenHistory';
import { dayInMonth, shiftDay } from './gardenTimeline';
import { isSeedbedOnlyActivity } from '../seedbed/recordedSeedbed';

export const calendarPanelId = 'timeline-calendar';
export const calendarButtonId = 'garden-calendar-button';

type Props = {
  day: string;
  entries: WorkEntry[];
  events: WorkEvent[];
  garden: GardenSummary;
  userId: string;
  visible: boolean;
  busy: boolean;
  refreshing: boolean;
  reading?: boolean;
  bedId?: string;
  onDay: (date: string) => void;
  onToday: () => void;
  onRefresh: () => void;
  onEntry: (entry: WorkEntry) => void;
  onClose: () => void;
  onFullCalendar?: () => void;
  selectionActions?: ReactNode;
  form?: ReactNode;
};

export function GardenCalendar({ day, entries, events, garden, userId, visible, busy, refreshing, onDay, onToday, onRefresh, onEntry, onClose,
  onFullCalendar, selectionActions, form, reading = false, bedId }: Props) {
  const { t, locale } = useI18n();
  const panelId = useScopedId(calendarPanelId);
  const monthId = `${panelId}-month`;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [status, setStatus] = useState('');
  const [activity, setActivity] = useState('');
  const [bed, setBed] = useState('');
  const [expanded, setExpanded] = useState(() => window.innerWidth >= 1024);
  const scroll = useRef<HTMLDivElement>(null);
  const hasForm = !!form;
  const today = useCalendarToday(visible);
  const gardens = useMemo(() => [garden], [garden]);
  const month = day.slice(0, 7);
  const harvestBedId = bedId ?? bed;
  const harvest = useHarvestCalendar({ userId, visible: visible && !hasForm && !refreshing, gardens, events, month, day, today,
    showMonth: expanded, bedKey: harvestBedId ? `${garden.id}:${harvestBedId}` : undefined });
  useEffect(() => {
    if (hasForm) scroll.current?.scrollTo?.(0, 0);
  }, [hasForm]);

  const button = 'min-h-11 min-w-11 shrink-0 cursor-pointer rounded-lg border border-stone-300 px-2 text-sm focus-visible:outline-2 focus-visible:outline-green-600 disabled:opacity-40 dark:border-stone-700';
  const bedChoices = new Map(entries.flatMap(entry => entry.bedId && entry.bedName ? [[entry.bedId, entry.bedName] as const] : []));
  for (const location of harvest.beds.values()) bedChoices.set(location.id, location.name);
  const filtered = entries.filter(entry => (!status || entry.status === status) && (!activity || entry.activityType === activity)
    && (bedId ? !entry.bedId || entry.bedId === bedId : !bed || entry.bedId === bed));
  const daily = filtered.filter(entry => entry.date === day);
  const agendaDate = parseDay(day)?.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

  return <EditorSidebar open id={calendarPanelId} title={t('timeline.calendar')} focusTarget={calendarButtonId} onClose={onClose} bodyRef={scroll}
    actions={!form && <>
        <button type="button" className={button} aria-label={t('timeline.refresh')} title={t('timeline.refresh')} disabled={refreshing} onClick={onRefresh}>↻</button>
        {onFullCalendar && <button type="button" className={button} aria-label={t('workspace.openFullCalendar')} title={t('workspace.openFullCalendar')} onClick={onFullCalendar}>⤢</button>}
      </>}>
      {form ?? <>
        <section aria-label={t('timeline.date')} className="space-y-2">
          <div className="flex items-center gap-1">
            <button type="button" className={button} aria-label={t('timeline.previousDay')} disabled={busy || !shiftDay(day, -1)} onClick={() => onDay(shiftDay(day, -1)!)}>←</button>
            <label className="min-w-0 flex-1">
              <span className="sr-only">{t('timeline.date')}</span>
              <input aria-label={t('timeline.date')} type="date" min="0001-01-01" max="9999-12-31" value={day} disabled={busy} onChange={event => onDay(event.target.value)}
                className="min-h-11 w-full min-w-0 rounded-lg border border-stone-300 bg-white px-2 text-sm dark:border-stone-700 dark:bg-stone-950 dark:[color-scheme:dark]" />
            </label>
            <button type="button" className={button} aria-label={t('timeline.nextDay')} disabled={busy || !shiftDay(day, 1)} onClick={() => onDay(shiftDay(day, 1)!)}>→</button>
            <button type="button" className={button} disabled={busy} onClick={onToday}>{t('timeline.today')}</button>
          </div>
          <button type="button" className="min-h-11 cursor-pointer rounded-lg px-2 text-sm font-medium underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-green-600"
            aria-expanded={expanded} aria-controls={monthId} onClick={() => setExpanded(!expanded)}>
            {t(expanded ? 'workspace.hideMonth' : 'workspace.showMonth')}
          </button>
          <div id={monthId} hidden={!expanded}>
            {expanded && <WorkMonthGrid compact showToday={false} month={month} day={day} entries={filtered} harvestCounts={harvest.counts} disabled={busy}
              onDay={onDay} onToday={onToday} onMonth={month => { const date = dayInMonth(day, month); if (date) onDay(date); }} />}
          </div>
        </section>
        <section aria-label={t('workspace.agenda')} className="space-y-3 border-t border-stone-200 pt-2 dark:border-stone-800">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0"><h3 className="text-sm font-semibold">{t('workspace.agenda')}</h3>
              <p className="text-xs text-stone-600 dark:text-stone-400">{agendaDate}</p>
            </div>
            <button type="button" className={button} aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen(!filtersOpen)}>{t('workspace.filters')}</button>
          </div>
          {filtersOpen && <div className="grid grid-cols-2 gap-2">
            <SelectField id="timeline-status" label={t('workspace.activityStatus')} value={status} onChange={event => setStatus(event.target.value)}>
              <option value="">{t('workspace.allStatuses')}</option>
              {(['planned', 'overdue', 'completed', 'cancelled'] as const).map(value =>
                <option key={value} value={value}>{t(value === 'planned' ? 'workspace.plannedStatus' : `timeline.${value}`)}</option>)}
            </SelectField>
            <SelectField id="timeline-activity" label={t('timeline.type')} value={activity} onChange={event => setActivity(event.target.value)}>
              <option value="">{t('workspace.allActivities')}</option>
              {activityTypes.map(value => <option value={value} key={value}>{t(`timeline.${value}`)}</option>)}
            </SelectField>
            {!bedId && (bedChoices.size > 0 || bed) && <div className="col-span-2">
              <SelectField id="timeline-bed" label={t('editor.bed')} value={bed} onChange={event => setBed(event.target.value)}>
                <option value="">{t('workspace.allBeds')}</option>
                {bed && !bedChoices.has(bed) && <option value={bed}>{t('editor.bed')}</option>}
                {[...bedChoices].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </SelectField>
            </div>}
          </div>}
          {reading && <p role="status" className="text-sm">{t('workspace.readingVersion')}</p>}
          <HarvestAgenda harvest={harvest} />
          {daily.length ? <ol className="space-y-2">{daily.map(entry => <li key={entry.id} className="space-y-2 rounded-lg border border-stone-300 p-3 dark:border-stone-700">
            <button type="button" className="min-h-11 w-full cursor-pointer rounded text-left text-sm focus-visible:outline-2 focus-visible:outline-green-600 disabled:opacity-50"
              disabled={busy || (entry.status === 'completed' && entry.historyRemoved && !isSeedbedOnlyActivity(entry.activityType))} onClick={() => onEntry(entry)}>
              <strong className="block break-words">{entry.title}</strong>
              <span className="text-xs">{t(entry.status === 'planned' ? 'timeline.planned' : `timeline.${entry.status}`, { date: entry.date })}{entry.bedName && ` · ${entry.bedName}`}{entry.task?.areaNumber && ` · ${t('editor.areaNumber', { number: entry.task.areaNumber })}`}</span>
            </button>
            {entry.historyRemoved && <p className="text-xs">{t('workspace.historyRemoved')}</p>}
            {entry.notes && <p className="whitespace-pre-wrap break-words text-sm">{entry.notes}</p>}
            {entry.task && <TaskWorkPreview work={entry.task} />}
          </li>)}</ol> : <p className="text-sm text-stone-600 dark:text-stone-400">{t('timeline.empty')}</p>}
        </section>
        {selectionActions && <section aria-label={t('workspace.versionActions')} className="space-y-2 border-t border-stone-200 pt-3 dark:border-stone-800">
          <h3 className="text-sm font-semibold">{t('workspace.versionActions')}</h3>
          {selectionActions}
        </section>}
      </>}
  </EditorSidebar>;
}
