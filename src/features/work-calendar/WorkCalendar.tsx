import { storageErrorText } from '../gardens/gardenErrors';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../../shared/ui/Button';
import { FilterSheet } from '../../shared/ui/FilterSheet';
import { Sheet } from '../../shared/ui/Sheet';
import { usePhoneLayout } from '../../shared/hooks/usePhoneLayout';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { SelectField } from '../../shared/ui/SelectField';
import { listGardens, loadGarden } from '../gardens/gardenRepository';
import type { GardenSummary, SavedGarden } from '../gardens/gardenDocument';
import type { useGardenHistory } from '../history/useGardenHistory';
import { TaskWorkPreview } from './TaskWorkFields';
import { dayKey, parseDay } from '../history/gardenHistory';
import { combineWork, filterWork, activityTypes } from './workModel';
import { calendarActivityTitle } from './activityTitle';
import type { GardenTask, WorkEntry, WorkEvent } from './workModel';
import { loadTask, loadWork, taskError } from './taskRepository';
import { WorkMonthGrid } from './WorkMonthGrid';
import { HarvestAgenda } from './HarvestAgenda';
import { useCalendarToday, useHarvestCalendar } from './useHarvestCalendar';
import { CancelTaskDialog, CompleteTaskDialog, TaskForm } from './TaskDialogs';

type CalendarFilters = { scope: string; selected: string[]; bed: string; status: string; activity: string };

type Data = { tasks: GardenTask[]; events: WorkEvent[]; planningAvailable?: boolean; checklistAvailable?: boolean };
type Dialog = { kind: 'edit' | 'complete'; task?: GardenTask; garden: SavedGarden; initialTitle?: string } | { kind: 'cancel'; task: GardenTask };
export type TimelineWorkCalendar = {
  revision: number;
  load: (gardenIds: string[]) => Promise<Data>;
  initialDay?: string;
  onEntry: (entry: WorkEntry) => Promise<void>;
  onPlan: (day: string, title?: string) => void;
};

export function WorkCalendar({ garden, userId, visible, planRequest, onOpenHistory, onOpenSync, editor, onFullCalendar, timeline }: {
  garden: SavedGarden;
  userId?: string;
  visible: boolean;
  planRequest?: { title: string; revision: number };
  editor?: ReturnType<typeof useGardenHistory>;
  onFullCalendar?: () => void;
  onOpenHistory: (entry: WorkEntry) => Promise<void>;
  onOpenSync?: () => void;
  timeline?: TimelineWorkCalendar;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const phone = usePhoneLayout();
  const statusLabel = (status: WorkEntry['status']) => t(status === 'planned' ? 'calendar.statusPlanned' : `timeline.${status}`);
  const [scope, setScope] = useState('current'), [selected, setSelected] = useState<string[]>([garden.id]);
  const [gardens, setGardens] = useState<GardenSummary[]>([garden]), [newGardenId, setNewGardenId] = useState(garden.id);
  const [bed, setBed] = useState(''), [status, setStatus] = useState(''), [activity, setActivity] = useState('');
  const [month, setMonth] = useState(() => (timeline?.initialDay ?? dayKey()).slice(0, 7)), [day, setDay] = useState(''), [allDates, setAllDates] = useState(!editor);
  const today = useCalendarToday(visible);
  const [refresh, setRefresh] = useState(0), [data, setData] = useState<Data>({ tasks: [], events: [] });
  const [loading, setLoading] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('');
  const [filtersOpen,setFiltersOpen] = useState(false);
  const [filterDraft, setFilterDraft] = useState<CalendarFilters>();
  const [toolsOpen, setToolsOpen] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(), [opening, setOpening] = useState(false);
  const generation = useRef(0), openingBusy = useRef(false), alive = useRef(true);
  const visibleRef = useRef(visible); visibleRef.current = visible;
  const lastPlanRequest = useRef<number>(0);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const ids = scope === 'all' ? gardens.map(item => item.id) : scope === 'selected' ? selected : [garden.id];
  const scopedGardens = useMemo(() => gardens.filter(item => scope === 'all' || (scope === 'selected' ? selected.includes(item.id) : item.id === garden.id)),
    [gardens, scope, selected, garden.id]);
  const selectedKey = selected.join(',');
  const historyRevision = editor ? JSON.stringify(editor.events.map(event => [event.id, event.eventVersion, event.date, event.title, event.notes])) : '';
  useEffect(() => { if (editor && !editor.current) { setDay(editor.date); setMonth(editor.date.slice(0, 7)); setAllDates(false); } }, [editor?.date, editor?.current, editor?.selected?.id]);
  useEffect(() => {
    if (!visible || !planRequest || planRequest.revision === lastPlanRequest.current || data.planningAvailable === undefined || loading) return;
    lastPlanRequest.current = planRequest.revision;
    if (!data.planningAvailable) { setError(t('calendar.planningUnavailableLegacy')); return; }
    if (timeline) { timeline.onPlan(day || today, planRequest.title); return; }
    setNewGardenId(garden.id);
    void open('edit', undefined, planRequest.title, garden.id);
  }, [visible, planRequest, loading, data.planningAvailable]);
  useEffect(() => {
    if (!visible) return;
    const token = ++generation.current; let active = true;
    setLoading(true); setError(''); setData({ tasks: [], events: [] });
    void (async () => {
      try {
        const available = editor ? [garden] : await listGardens();
        const chosen = scope === 'all' ? available.map(item => item.id) : scope === 'selected' ? selectedKey.split(',').filter(Boolean) : [garden.id];
        if (chosen.some(id => !available.some(item => item.id === id))) throw Error(t('calendar.selectionStale'));
        const result = await (timeline?.load ?? loadWork)(chosen);
        if (active && token === generation.current) { setGardens(available); setData({ ...result, planningAvailable: result.planningAvailable ?? true, checklistAvailable: result.checklistAvailable ?? true }); }
      } catch (problem) { if (active && token === generation.current) setError(storageErrorText(taskError(problem), t)); }
      finally { if (active && token === generation.current) setLoading(false); }
    })();
    return () => { active = false; };
  }, [garden.id, scope, selectedKey, refresh, visible, historyRevision, timeline?.revision]);
  const events = editor && !editor.loading && !editor.error ? [...data.events.filter(event => event.deleted), ...editor.events.map(event => {
    const metadata = data.events.find(item => item.id === event.id);
    return { ...event, deleted: false, layoutOnly: metadata?.layoutOnly ?? event.layoutOnly,
      bedName: metadata?.bedName ?? garden.beds.find(bed => bed.id === event.bedId)?.name };
  })] : data.events;
  const entries = combineWork(data.tasks, events, today, (task, stored) => calendarActivityTitle(task, stored, t, display.plant))
    .filter(entry => !editor?.bedId || !entry.bedId || entry.bedId === editor.bedId);
  const baseFilters = { gardenIds: ids, bed, status, activity, month, day: '', allDates: true };
  const filtered = filterWork(entries, { ...baseFilters, day, allDates })
    .sort((a, b) => b.date.localeCompare(a.date));
  const calendarEntries = filterWork(entries, baseFilters);
  const harvest = useHarvestCalendar({ userId, visible: visible && !loading && data.planningAvailable !== undefined,
    gardens: scopedGardens, events: data.events, month, day, today, bedKey: bed });
  const bedChoices = new Map(entries.filter(entry => entry.bedId && ids.includes(entry.gardenId)).map(entry => [`${entry.gardenId}:${entry.bedId}`, {
    gardenId: entry.gardenId, name: entry.bedName ?? garden.beds.find(item => item.id === entry.bedId)?.name ?? t('calendar.recordedBed'),
  }]));
  for (const [key, location] of harvest.beds) bedChoices.set(key, location);
  const gardenName = (id: string) => id === garden.id ? garden.name : gardens.find(item => item.id === id)?.name ?? t('calendar.missingGarden');
  async function open(kind: 'edit' | 'complete', task?: GardenTask, initialTitle?: string, forcedGardenId?: string) {
    if (openingBusy.current) return;
    openingBusy.current = true; setOpening(true); setError(''); setMessage('');
    try {
      const saved = await loadGarden(task?.gardenId ?? forcedGardenId ?? newGardenId);
      if (kind === 'complete' && task?.bedId && !saved.beds.some(bed => bed.id === task.bedId)) throw Error(t('calendar.taskBedMissing'));
      if (alive.current && visibleRef.current) setDialog({ kind, task, garden: saved, initialTitle });
    } catch (problem) { if (alive.current) setError(storageErrorText(taskError(problem), t)); }
    finally { openingBusy.current = false; if (alive.current) setOpening(false); }
  }
  function saved(task: GardenTask) {
    setDialog(undefined); setMessage(task.status === 'completed' ? t('calendar.completed') : task.status === 'cancelled' ? t('calendar.taskCancelled') : t('calendar.taskSaved', { date: task.plannedDate }));
    setData(current => ({ ...current, tasks: [...current.tasks.filter(item => item.id !== task.id), task] }));
    setRefresh(value => value + 1);
    if (editor) void editor.refresh();
  }
  async function history(entry: WorkEntry) {
    if (openingBusy.current) return; openingBusy.current = true; setOpening(true); setError('');
    try { await (timeline?.onEntry ?? onOpenHistory)(entry); } catch (problem) { if (alive.current) setError(storageErrorText(taskError(problem), t)); }
    finally { openingBusy.current = false; if (alive.current) setOpening(false); }
  }
  const disabled = opening || !!editor?.loading || !!editor?.saving;
  const unavailable = data.planningAvailable === false ? <p role="status" className="text-xs text-stone-600 dark:text-stone-400">{t('calendar.planningUnavailable')}</p> : null;
  const planning = timeline ? <Button disabled={loading || opening || data.planningAvailable === false}
    onClick={() => { setToolsOpen(false); timeline.onPlan(day || today); }}>{t('calendar.plan')}</Button> : <div className={`grid items-end gap-3 ${editor ? '' : 'sm:grid-cols-[1fr_auto]'}`}>
      {!editor && <SelectField id="new-task-garden" label={t('calendar.planIn')} value={newGardenId} onChange={e => setNewGardenId(e.target.value)}>
        {gardens.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </SelectField>}
      <Button disabled={disabled || loading || data.planningAvailable === false || !gardens.some(item => item.id === newGardenId)} onClick={() => { setToolsOpen(false); void open('edit'); }}>{t('calendar.plan')}</Button>
    </div>;
  const currentFilters = { scope, selected, bed, status, activity };
  const filterValues = filterDraft ?? currentFilters;
  const filterCount = Number(scope !== 'current') + Number(!!bed) + Number(!!status) + Number(!!activity);
  function applyFilters(values: CalendarFilters) {
    setScope(values.scope); setSelected(values.selected); setBed(values.bed); setActivity(values.activity);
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
  const filters = <div className={`grid gap-3 ${phone ? '' : editor ? 'grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-4'}`}>
      {!editor && <SelectField id="work-gardens" label={t('workspace.gardens')} value={filterValues.scope} onChange={event => changeFilters({ scope: event.target.value, bed: '' })}>
        <option value="current">{t('calendar.currentGarden')}</option><option value="selected">{t('calendar.selectedGardens')}</option><option value="all">{t('calendar.allGardens')}</option>
      </SelectField>}
      {!editor?.bedId && <SelectField id="work-bed" label={t('record.bedLabel')} value={filterValues.bed} onChange={event => changeFilters({ bed: event.target.value })}><option value="">{t('calendar.allBeds')}</option>
        {filterValues.bed && !bedChoices.has(filterValues.bed) && <option value={filterValues.bed}>{t('editor.bed')}</option>}
        {[...bedChoices].map(([key, location]) => <option key={key} value={key}>{gardenName(location.gardenId)} · {location.name}</option>)}
      </SelectField>}
      <SelectField id="work-status" label={t('calendar.status')} value={filterValues.status} onChange={event => changeFilters({ status: event.target.value })}>
        <option value="">{t('calendar.activeStatuses')}</option>{(['planned','overdue','completed','cancelled'] as const).map(value => <option key={value} value={value}>{statusLabel(value)}</option>)}
      </SelectField>
      <SelectField id="work-type" label={t('timeline.type')} value={filterValues.activity} onChange={event => changeFilters({ activity: event.target.value })}><option value="">{t('calendar.allActivities')}</option>{activityTypes.map(type => <option key={type} value={type}>{t(`timeline.${type}`)}</option>)}</SelectField>
    </div>;
  const gardenSelection = !editor && filterValues.scope === 'selected' && <fieldset className="flex flex-wrap gap-3 rounded-lg border border-stone-200 p-3 dark:border-stone-700">
    <legend className="text-sm font-medium">{t('calendar.chooseGardens')}</legend>
    {gardens.map(item => <label key={item.id} className="flex min-h-11 min-w-0 items-center gap-2 text-sm">
      <input className="shrink-0" type="checkbox" checked={filterValues.selected.includes(item.id)} onChange={event => changeFilters({
        selected: event.target.checked ? [...filterValues.selected, item.id] : filterValues.selected.filter(id => id !== item.id), bed: '',
      })} /><span className="min-w-0 break-words">{item.name}</span>
    </label>)}
  </fieldset>;
  const refreshWork = () => { setRefresh(value=>value+1); if (editor) void editor.refresh(); };
  const refreshControls = <div className={timeline ? 'flex w-full gap-2 sm:w-auto sm:[&>button]:w-auto' : 'flex gap-2'}>
    <Button type="button" variant="secondary" onClick={refreshWork} disabled={loading || disabled}>{t(timeline ? 'timeline.refresh' : 'calendar.refreshWork')}</Button>
    {onOpenSync && <Button type="button" variant="secondary" onClick={onOpenSync}>{t('calendarSync.title')}</Button>}
  </div>;
  const rangeLabel = day ? parseDay(day)!.toLocaleDateString(locale,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}) : allDates ? t('calendar.allDates') : parseDay(`${month}-01`)!.toLocaleDateString(locale,{month:'long',year:'numeric',timeZone:'UTC'});
  return <div className="space-y-4">
    {!phone && editor && <section aria-label={t('calendar.commands')} className="space-y-3 border-b border-stone-200 pb-3 dark:border-stone-700">
      <div className={`grid ${onFullCalendar?'grid-cols-[minmax(0,1fr)_auto_auto_auto]':'grid-cols-[minmax(0,1fr)_auto_auto]'} items-center gap-2`}>
        {planning}
        <button type="button" aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(value=>!value)} className="min-h-11 cursor-pointer rounded-lg border border-stone-300 px-2 text-xs font-medium dark:border-stone-700">{t('calendar.filters')}</button>
        <button type="button" aria-label={t('calendar.refreshWork')} title={t('calendar.refresh')} disabled={loading||disabled} onClick={refreshWork} className="min-h-11 min-w-11 cursor-pointer rounded-lg border border-stone-300 text-lg disabled:opacity-40 dark:border-stone-700">↻</button>
        {onFullCalendar?<button type="button" aria-label={t('calendar.openFull')} title={t('calendar.openFull')} disabled={disabled} onClick={onFullCalendar} className="min-h-11 min-w-11 cursor-pointer rounded-lg border border-stone-300 text-lg disabled:opacity-40 dark:border-stone-700">⤢</button>:null}
      </div>
      {filtersOpen&&filters}
      {unavailable}
    </section>}
    {!phone && !editor && <section className="space-y-3 border-b border-stone-200 pb-4 dark:border-stone-800">
      {timeline ? <div className="flex flex-wrap items-center gap-2 sm:[&>button]:w-auto">
        <div className="min-w-0 flex-1 sm:flex-none">{planning}</div>
        <Button type="button" variant="secondary" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>
          {t('workspace.filters')}
        </Button>
        {refreshControls}
      </div> : planning}
      {unavailable}
      {(!timeline || filtersOpen) && filters}
    </section>}
    {!phone && (!timeline || filtersOpen) && gardenSelection}
    {phone && <section aria-label={t('calendar.commands')} className="space-y-3">
      <div className="flex items-center gap-2">
        <Button type="button" variant="secondary" width="auto" aria-haspopup="dialog" onClick={() => setFilterDraft(currentFilters)}>
          {filterCount ? t('phone.activeFilters', { count: filterCount }) : t('workspace.filters')}
        </Button>
        <Button type="button" variant="secondary" width="auto" aria-haspopup="dialog" onClick={() => setToolsOpen(true)}>{t('phone.tools')}</Button>
      </div>
      {unavailable}
    </section>}
    {phone && filterDraft && <FilterSheet onClear={() => setFilterDraft({ scope: 'current', selected: [garden.id], bed: '', status: '', activity: '' })}
      onClose={() => setFilterDraft(undefined)} onApply={() => { applyFilters(filterDraft); setFilterDraft(undefined); }}>
      {filters}{gardenSelection}
    </FilterSheet>}
    {phone && toolsOpen && <Sheet title={t('phone.tools')} onClose={() => setToolsOpen(false)}>
      <div className="space-y-3">
        {planning}
        <Button type="button" variant="secondary" disabled={loading || disabled} onClick={() => { setToolsOpen(false); refreshWork(); }}>{t('calendar.refreshWork')}</Button>
        {onOpenSync && <Button type="button" variant="secondary" onClick={() => { setToolsOpen(false); onOpenSync(); }}>{t('calendarSync.title')}</Button>}
        {onFullCalendar && <Button type="button" variant="secondary" onClick={() => { setToolsOpen(false); onFullCalendar(); }}>{t('calendar.openFull')}</Button>}
      </div>
    </Sheet>}
    {message && <p role="status" className="text-sm text-green-800 dark:text-green-300">{message}</p>}
    {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
    {loading && <p role="status" className="text-sm">{t('calendar.loading')}</p>}
    {!ids.length && <p className="text-sm">{t('calendar.chooseAtLeastOne')}</p>}
    <div className={`grid items-start gap-4 ${editor ? '' : 'lg:grid-cols-[minmax(19rem,2fr)_minmax(0,3fr)]'}`}>
      <WorkMonthGrid compact={!!editor} disabled={!!editor?.saving} month={month} day={day} entries={calendarEntries} harvestCounts={userId ? harvest.counts : undefined} onMonth={value => { setMonth(value); setDay(''); setAllDates(false); }} onDay={value => { setDay(value); setMonth(value.slice(0, 7)); setAllDates(false); if (editor) void editor.selectDate(value); }} onToday={() => { setMonth(today.slice(0, 7)); setDay(today); setAllDates(false); if (editor) void editor.selectDate(today); }} />
      <section aria-label={t('calendar.agenda')} className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2"><div className="mr-auto min-w-0"><h2 className="font-semibold">{t('calendar.activities')}</h2><p className="text-xs text-stone-500">{rangeLabel} · {t(filtered.length === 1 ? 'calendar.activityCount' : 'calendar.activitiesCount', { count: filtered.length.toLocaleString(locale) })}</p></div>
          <button type="button" className="min-h-11 cursor-pointer rounded-lg px-2 text-xs font-medium underline" aria-pressed={!day&&!allDates} onClick={() => { setDay(''); setAllDates(false); }}>{t('calendar.wholeMonth')}</button>
          <button type="button" className="min-h-11 cursor-pointer rounded-lg px-2 text-xs font-medium underline" aria-pressed={allDates} onClick={() => { setDay(''); setAllDates(true); }}>{t('calendar.allDates')}</button>
        </div>
        {userId && <HarvestAgenda harvest={harvest} showGarden={scopedGardens.length > 1} />}
        {!loading && !error && !filtered.length && <p className="text-sm">{t('calendar.noMatching')}</p>}
        <ul className="space-y-3">{filtered.map(entry => <li key={entry.id} className="min-w-0 space-y-2 rounded-xl border border-stone-200 bg-white p-3 text-sm dark:border-stone-700 dark:bg-stone-900">
          <h3 className="break-words font-semibold">{entry.title}</h3>
          <p className={`font-medium ${entry.status === 'overdue' ? 'text-red-700 dark:text-red-300' : entry.status === 'completed' ? 'text-green-800 dark:text-green-300' : entry.status === 'planned' ? 'text-amber-800 dark:text-amber-300' : 'text-stone-500'}`}>{statusLabel(entry.status)} · {entry.date} · {t(`timeline.${entry.activityType}`)}{(entry.event?.eventVersion ?? 1) > 1 && ` · ${t('calendar.corrected')}`}</p>
          <p className="break-words">{gardenName(entry.gardenId)} · {entry.bedName ?? (entry.bedId ? t('calendar.recordedBed') : t('timeline.whole'))}{entry.task?.areaNumber && ` · ${t('editor.areaNumber', { number: entry.task.areaNumber })}`}</p>
          {entry.status === 'completed' && entry.plannedDate && <p className="text-xs text-stone-500">{t('calendar.plannedFor', { date: entry.plannedDate })}</p>}
          {entry.notes && <p className="whitespace-pre-wrap break-words">{entry.notes}</p>}
          {entry.task&&<TaskWorkPreview work={entry.task} />}
          {entry.historyRemoved && !loading && !editor?.loading && !editor?.error && <p className="text-xs text-stone-500">{t('calendar.removedHistory')}</p>}
          {(entry.event || (timeline && entry.task && !entry.historyRemoved)) && <Button variant="secondary" aria-label={editor ? t('calendar.viewCompleted', { title: entry.title }) : undefined} aria-pressed={editor ? !editor.current && editor.selected?.id === entry.event?.id : undefined} disabled={disabled} onClick={() => void history(entry)}>{entry.event ? editor ? t('calendar.viewRecord') : t('calendar.openHistory') : t('calendar.openActivity')}</Button>}
          {!timeline && entry.task?.status === 'planned' && <div className="space-y-2 border-t border-stone-200 pt-3 dark:border-stone-700"><div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" disabled={disabled} onClick={() => void open('edit', entry.task)}>{t('calendar.editTask')}</Button>
            <Button disabled={disabled} onClick={() => void open('complete', entry.task)}>{t('calendar.recordCompletion')}</Button>
            </div><details><summary className="min-h-11 cursor-pointer py-3 text-xs font-medium text-stone-500">{t('calendar.taskOptions')}</summary>
              <Button variant="danger" disabled={disabled} onClick={() => setDialog({ kind: 'cancel', task: entry.task! })}>{t('calendar.cancelTask')}</Button>
            </details>
          </div>}
        </li>)}</ul>
      </section>
    </div>
    {!phone && !editor && !timeline && <nav aria-label={t('calendar.navigation')} className="space-y-2 border-t border-stone-200 pt-3 dark:border-stone-700">
      {refreshControls}
      {!editor&&onFullCalendar&&<Button variant="secondary" disabled={disabled} onClick={onFullCalendar}>{t('calendar.openFull')}</Button>}
    </nav>}
    {dialog?.kind === 'edit' && <TaskForm key={dialog.task?.id ?? `new:${dialog.garden.id}`} garden={dialog.garden} task={dialog.task} initialBedId={editor?.bedId} checklistAvailable={data.checklistAvailable!==false} initialTitle={dialog.initialTitle} initialDate={day || today} onSaved={saved} onClose={() => setDialog(undefined)} />}
    {dialog?.kind === 'complete' && dialog.task && <CompleteTaskDialog task={dialog.task} initialGarden={dialog.garden} onSaved={saved} onClose={() => setDialog(undefined)} onReload={async () => {
      const task = await loadTask(dialog.task!.id); if (task.status !== 'planned') throw Error(t('calendar.taskNotPlanned'));
      const garden = await loadGarden(task.gardenId); if (task.bedId && !garden.beds.some(bed => bed.id === task.bedId)) throw Error(t('calendar.reloadBedMissing'));
      return { task, garden };
    }} />}
    {dialog?.kind === 'cancel' && <CancelTaskDialog task={dialog.task} onSaved={saved} onClose={() => setDialog(undefined)} />}
  </div>;
}
