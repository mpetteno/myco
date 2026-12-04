import { useCallback, useEffect, useRef, useState } from 'react';
import type { ComponentProps } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { WorkspaceNav, useWorkspaceNavigation, useWorkspaceBeforeSignOut } from '../../shared/navigation/WorkspaceNavigation';
import { useVisualViewport } from '../../shared/hooks/useVisualViewport';
import { FieldScope } from '../../shared/ui/FieldScope';
import { Sheet } from '../../shared/ui/Sheet';
import { Button } from '../../shared/ui/Button';
import { PageHeader } from '../../shared/ui/PageHeader';
import { EditorScreen } from '../../shared/ui/EditorScreen';
import { ThemeToggle } from '../appearance/ThemeToggle';
import { GardenPage } from '../garden/GardenPage';
import type { GardenSession } from '../garden/GardenPage';
import { loadGarden } from '../gardens/gardenRepository';
import type { GardenDocument, SavedGarden } from '../gardens/gardenDocument';
import type { HistoryDraftBridge } from '../history/historyDraft';
import type { GardenEventDetails } from '../history/gardenHistory';
import { dayKey, parseDay } from '../history/gardenHistory';
import { loadGardenEvent } from '../history/historyRepository';
import { saveHistoricalEvent, deleteHistoryEntry } from '../history/historyEditingRepository';
import { CalendarPage } from '../work-calendar/CalendarPage';
import { combineWork } from '../work-calendar/workModel';
import type { WorkEntry, WorkEvent, TaskDetails } from '../work-calendar/workModel';
import { WorkspaceHeader } from './WorkspaceHeader';
import type { EditorHeaderContext } from './WorkspaceHeader';
import type { GardenDraft, GardenDraftSummary, GardenCorrection, GardenInspection, GardenWorkspacePage, GardenWorkspaceView, PlannedTask } from './gardenTimeline';
import { documentOf, formatDraftDate, inspectionDocument, sameDocument, latestRecorded } from './gardenTimeline';
import { listDrafts, loadDraft, saveDraft, removeDraft, loadPlannedTask, loadTimelineWork, planDraft, revisePlan, completePlan, recordDraft, timelineError } from './timelineRepository';
import { TimelineDialog } from './TimelineDialog';
import type { TimelineAction } from './TimelineDialog';
import { GardenInspectionPage } from './GardenInspectionPage';
import { GardenDraftPage } from './GardenDraftPage';
import { GardenSettingsDialog } from './GardenSettingsDialog';
import { GardenCalendar } from './GardenCalendar';
import { TimelineSelectionActions } from './TimelineSelectionActions';
import type { SelectionAction } from './TimelineSelectionActions';
import { TimelinePreview } from './TimelinePreview';
import type { EditorCalendar } from './editorCalendar';
import { isSeedbedOnlyActivity } from '../seedbed/recordedSeedbed';
import type { SeedbedActual, SeedbedEvent } from '../seedbed/recordedSeedbed';
import type { SaveSeedbedAdjustment } from '../seedbed/RecordedSeedbedView';
import { loadRecordedSeedbed, recordSeedbedAdjustment } from '../seedbed/recordedSeedbedRepository';

type Props = Omit<ComponentProps<typeof GardenPage>, 'session' | 'historyDraft'> & {
  onCurrentState?: (garden: SavedGarden) => void;
  fullCalendar?: { active: boolean; onBack: () => void; backLabel: string };
};

type Action = {
  kind: TimelineAction;
  garden: SavedGarden;
  title: string;
  date: string;
  notes?: string;
  task?: PlannedTask;
  record?: Extract<GardenInspection, { kind: 'recorded' }>['event'];
  bedId?: string;
  surface?: 'picker' | 'editor' | 'inspection' | 'full';
};

type CalendarScope = { bedId?: string; day: string; preview?: GardenInspection };

async function readEntry(entry: WorkEntry): Promise<GardenInspection> {
  if (entry.event) return { kind: 'recorded', date: entry.date, event: await loadGardenEvent(entry.gardenId, entry.event.id) };
  if (entry.task) return readTask(entry.task);
  return { kind: 'empty', date: entry.date };
}

async function readTask(task: PlannedTask): Promise<GardenInspection> {
  const latest = await loadPlannedTask(task.id);
  if (latest.status === 'completed' && latest.completionEventId) {
    const event = await loadGardenEvent(task.gardenId, latest.completionEventId);
    return { kind: 'recorded', date: event.date, event };
  }
  if (latest.status === 'completed' && isSeedbedOnlyActivity(latest.activityType)) {
    return { kind: 'seedbed', date: latest.completedDate ?? latest.plannedDate, task: latest };
  }
  return { kind: 'planned', date: latest.plannedDate, task: latest };
}

async function readDate(gardenId: string, date: string, events: WorkEvent[]): Promise<GardenInspection> {
  const latest = latestRecorded(events, date);
  return latest ? { kind: 'recorded', date, event: await loadGardenEvent(gardenId, latest.id) } : { kind: 'empty', date };
}

function viewForInspection(inspection: GardenInspection): GardenWorkspaceView {
  return inspection.kind === 'seedbed' || (inspection.kind === 'planned' && isSeedbedOnlyActivity(inspection.task.activityType))
    ? 'seedbed' : 'layout';
}

export function GardenTimelinePage(props: Props) {
  const { t, locale } = useI18n();
  const navigation = useWorkspaceNavigation();
  const viewport = useVisualViewport();
  const [metadata, setMetadata] = useState(props.garden);
  const [actualGarden, setActualGarden] = useState(() => ({ ...props.garden, beds: [] as SavedGarden['beds'] }));
  const [page, setPage] = useState<GardenWorkspacePage>('inspect');
  const [gardenView, setGardenView] = useState<GardenWorkspaceView>('layout');
  const [inspection, setInspection] = useState<GardenInspection>({ kind: 'empty', date: dayKey() });
  const inspectionRef = useRef(inspection);
  inspectionRef.current = inspection;
  const [drafts, setDrafts] = useState<GardenDraftSummary[]>([]);
  const [tasks, setTasks] = useState<PlannedTask[]>([]);
  const [events, setEvents] = useState<WorkEvent[]>([]);
  const [seedbedEvents, setSeedbedEvents] = useState<SeedbedEvent[]>();
  const [seedbedError, setSeedbedError] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [workLoaded, setWorkLoaded] = useState(false);
  const [draft, setDraft] = useState<GardenDraft>();
  const [editorRevision, setEditorRevision] = useState(0);
  const [correction, setCorrection] = useState<GardenCorrection>();
  const draftRef = useRef<GardenDraft>(undefined);
  const correctionRef = useRef(correction);
  correctionRef.current = correction;
  const editor = useRef<HistoryDraftBridge>(null);
  const corrector = useRef<HistoryDraftBridge>(null);
  const correctionDirty = useRef(false);
  const correctionValid = useRef(true);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [action, setAction] = useState<Action>();
  const [settings, setSettings] = useState(false);
  const [chooserOpen, setChooserOpen] = useState<false | 'choose' | 'manage'>(false);
  const [inspectionCalendar, setInspectionCalendar] = useState(false);
  const [editorCalendar, setEditorCalendar] = useState<CalendarScope>();
  const [previewReading, setPreviewReading] = useState(false);
  const [localFullOpen, setLocalFullOpen] = useState(false);
  const [fullVisit, setFullVisit] = useState(false);
  const [fullRevision, setFullRevision] = useState(0);
  const [fullSelection, setFullSelection] = useState<{ garden: SavedGarden; value: GardenInspection }>();
  const fullOpen = props.fullCalendar?.active ?? localFullOpen;
  const fullOpenRef = useRef(fullOpen);
  fullOpenRef.current = fullOpen;
  const [requestedPlan, setRequestedPlan] = useState<{ date: string; title?: string }>();
  const [discard, setDiscard] = useState<{ run: () => void }>();
  const [attachment, setAttachment] = useState<PlannedTask>();
  const [draftError, setDraftError] = useState<string | null>(null);
  const onSaveError = useCallback((value: string | null) => setDraftError(value), []);
  const busyRef = useRef(false);
  const generation = useRef(0);
  const previewGeneration = useRef(0);
  const fullGeneration = useRef(0);
  const refreshGeneration = useRef(0);
  const alive = useRef(true);
  const tokens = useRef(new Map<string, string>());

  function token(key: string) {
    let value = tokens.current.get(key);
    if (!value) {
      value = crypto.randomUUID();
      tokens.current.set(key, value);
    }
    return value;
  }

  function fail(problem: unknown) {
    const failure = timelineError(problem);
    setError(failure.translationKey ? t(failure.translationKey) : failure.message);
  }

  async function run(operation: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError('');
    try { await operation(); }
    catch (problem) { if (alive.current) fail(problem); }
    finally {
      busyRef.current = false;
      if (alive.current) setBusy(false);
    }
  }

  async function flushDraft() {
    const problem = await editor.current?.beforeLeaving();
    if (problem) throw new Error(problem);
    return editor.current?.getCurrent();
  }

  function request(operation: () => void) {
    if (navigation) navigation.request(operation);
    else operation();
  }

  function guarded(operation: () => Promise<void>) {
    request(() => void run(async () => { await flushDraft(); await operation(); }));
  }

  useEffect(() => {
    alive.current = true;
    void refresh(true);
    return () => {
      alive.current = false;
      generation.current++;
      previewGeneration.current++;
      fullGeneration.current++;
      refreshGeneration.current++;
    };
  }, [props.garden.id]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (correctionRef.current && (correctionDirty.current || !correctionValid.current)) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  useWorkspaceBeforeSignOut(async () => {
    if (correctionRef.current) {
      const problem = await corrector.current?.beforeLeaving();
      if (problem) return problem;
      if (correctionDirty.current || !correctionValid.current) return t('timeline.discardHelp');
    }
    return await editor.current?.beforeLeaving() ?? null;
  });

  async function inspect(operation: () => Promise<GardenInspection>) {
    const id = ++generation.current;
    setReading(true);
    setError('');
    try {
      const next = await operation();
      if (alive.current && id === generation.current) setInspection(next);
    } catch (problem) {
      if (alive.current && id === generation.current) fail(problem);
    } finally {
      if (alive.current && id === generation.current) setReading(false);
    }
  }

  function showDate(date: string, values = events) {
    if (parseDay(date)) void inspect(() => readDate(metadata.id, date, values));
  }

  function openActivity(operation: () => Promise<GardenInspection>, activity?: PlannedTask['activityType']) {
    setGardenView(activity && isSeedbedOnlyActivity(activity) ? 'seedbed' : 'layout');
    void inspect(operation);
  }

  async function refresh(initial = false, updateInspection = true) {
    const id = ++refreshGeneration.current;
    const inspectionRequest = generation.current;
    setRefreshing(true);
    const [summaries, work, seedbed] = await Promise.allSettled([
      listDrafts(metadata.id), loadTimelineWork([metadata.id]), loadRecordedSeedbed(metadata.id),
    ]);
    if (!alive.current || id !== refreshGeneration.current) return;
    setRefreshing(false);
    if (seedbed.status === 'fulfilled') setSeedbedEvents(seedbed.value);
    setSeedbedError(seedbed.status === 'rejected');
    if (summaries.status === 'fulfilled') {
      setDrafts(summaries.value);
      setLoaded(true);
    } else fail(summaries.reason);
    setWorkLoaded(true);
    if (work.status === 'rejected') {
      fail(work.reason);
      return;
    }
    setTasks(work.value.tasks);
    setEvents(work.value.events);
    if (!updateInspection || inspectionRequest !== generation.current) return;
    const selected = inspectionRef.current;
    if (initial || selected.kind === 'empty') showDate(selected.date, work.value.events);
    else if (selected.kind === 'recorded' && work.value.events.some(value => value.id === selected.event.id && !value.deleted)) {
      void inspect(async () => ({ ...selected, event: await loadGardenEvent(metadata.id, selected.event.id) }));
    } else if (selected.kind === 'planned' || selected.kind === 'seedbed') void inspect(() => readTask(selected.task));
    else showDate(selected.date, work.value.events);
  }

  const currentEvent = latestRecorded(events);
  useEffect(() => {
    if (!workLoaded) return;
    let cancelled = false;
    const actual = currentEvent ? loadGardenEvent(metadata.id, currentEvent.id).then(value => value.document)
      : Promise.resolve({ dimensions: metadata.dimensions, beds: [] });
    void actual.then(document => {
      if (cancelled) return;
      const recorded = { ...metadata, ...document, name: metadata.name };
      setActualGarden(recorded);
      props.onCurrentState?.(recorded);
    }).catch(problem => { if (!cancelled) fail(problem); });
    return () => { cancelled = true; };
  }, [currentEvent?.id, currentEvent?.eventVersion, metadata, props.onCurrentState, workLoaded]);

  function closeEditorCalendar() {
    previewGeneration.current++;
    setPreviewReading(false);
    setEditorCalendar(undefined);
  }

  function adoptDraft(value: GardenDraft) {
    closeEditorCalendar();
    setError('');
    draftRef.current = value;
    setDraft(value);
    setEditorRevision(previous => previous + 1);
    setDrafts(previous => [...previous.filter(item => item.id !== value.id), { ...value, creatorLabel: value.creatorLabel ?? previous.find(item => item.id === value.id)?.creatorLabel }]);
  }

  function reviewRequestedPlan(value: GardenDraft) {
    if (!requestedPlan && !attachment) return;
    const date = attachment?.plannedDate ?? requestedPlan?.date ?? dayKey();
    setAction({ kind: 'plan', surface: 'editor', garden: { ...metadata, ...value.document, version: value.version },
      title: attachment?.title ?? requestedPlan?.title ?? value.title, date, task: attachment, notes: attachment?.notes });
    setEditorCalendar({ day: date });
    setRequestedPlan(undefined);
  }

  function chooseDraft(id: string) {
    if (!id) return;
    if (id === draftRef.current?.id) {
      setChooserOpen(false);
      if (attachment || requestedPlan) {
        const date = attachment?.plannedDate ?? requestedPlan?.date ?? dayKey();
        setEditorCalendar({ day: date });
        beginDraft('plan', date, undefined, requestedPlan?.title, 'editor');
        setRequestedPlan(undefined);
      }
      return;
    }
    guarded(async () => {
      const value = await loadDraft(id);
      adoptDraft(value);
      setChooserOpen(false);
      reviewRequestedPlan(value);
    });
  }

  function openFullCalendar() {
    setFullVisit(true);
    if (props.onOpenCalendar) props.onOpenCalendar();
    else setLocalFullOpen(true);
  }

  function closeFullCalendar() {
    fullGeneration.current++;
    setFullSelection(undefined);
    if (props.fullCalendar) props.fullCalendar.onBack();
    else setLocalFullOpen(false);
  }

  async function openFullEntry(entry: WorkEntry) {
    const id = ++fullGeneration.current;
    const [value, garden] = await Promise.all([
      readEntry(entry), entry.gardenId === metadata.id ? Promise.resolve(metadata) : loadGarden(entry.gardenId),
    ]);
    if (alive.current && fullOpenRef.current && id === fullGeneration.current) setFullSelection({ garden, value });
  }

  useEffect(() => {
    if (fullOpen) return;
    fullGeneration.current++;
    setFullSelection(undefined);
  }, [fullOpen]);

  function planFromFull(date: string, title?: string) {
    if (draftRef.current) beginDraft('plan', date, editorCalendar?.bedId, title, 'full');
    else {
      setRequestedPlan({ date, title });
      setChooserOpen('choose');
      setPage('drafts');
      closeFullCalendar();
    }
  }

  function openDrafts() { setChooserOpen('choose'); setPage('drafts'); }

  function leaveCorrection(next: () => void) {
    request(() => {
      if (correctionRef.current && (correctionDirty.current || !correctionValid.current)) setDiscard({ run: next });
      else next();
    });
  }

  function clearCorrection() {
    setCorrection(undefined);
    correctionRef.current = undefined;
    correctionDirty.current = false;
    correctionValid.current = true;
  }

  function changePage(next: GardenWorkspacePage) {
    const navigate = () => {
      if (next === 'drafts') openDrafts();
      else {
        setRequestedPlan(undefined);
        setChooserOpen(false);
        setPage(next);
      }
    };
    if (next !== 'drafts' && correctionRef.current) {
      leaveCorrection(() => { clearCorrection(); navigate(); });
    } else if (action) request(() => { setAction(undefined); navigate(); });
    else navigate();
  }

  function changeGardenView(next: GardenWorkspaceView) {
    if (next === gardenView) return;
    request(() => {
      setGardenView(next);
      if (page === 'inspect' && next === 'layout' && viewForInspection(inspection) === 'seedbed') showDate(inspection.date);
      if (page === 'drafts' && editorCalendar?.preview) returnToDraft();
    });
  }

  async function initialDocument(): Promise<GardenDocument> {
    const current = latestRecorded(events);
    return current ? (await loadGardenEvent(metadata.id, current.id)).document
      : { name: metadata.name, dimensions: metadata.dimensions, beds: [] };
  }

  function beginCopy(selection?: GardenInspection, duplicate = false) {
    guarded(async () => {
      const document = selection ? inspectionDocument(selection) : duplicate ? editor.current?.getCurrent() : await initialDocument();
      if (!document) throw new Error(t('workspace.noState'));
      setPage('drafts');
      setChooserOpen(mode => mode || 'choose');
      setAction({ kind: 'copy', surface: 'picker', garden: { ...metadata, ...documentOf(document) },
        title: duplicate ? draftRef.current?.title ?? metadata.name : metadata.name, date: selection?.date ?? dayKey() });
    });
  }

  function beginDraft(kind: TimelineAction, date = dayKey(), bedId?: string, title?: string, surface?: Action['surface']) {
    guarded(async () => {
      const current = editor.current?.getCurrent();
      const selected = draftRef.current;
      if (!current || !selected) return;
      const task = kind === 'plan' ? attachment : undefined;
      setAction({ kind, garden: current, title: task?.title ?? title ?? selected.title, date: task?.plannedDate ?? date,
        task, notes: task?.notes, bedId, surface });
    });
  }

  function startCorrection(selection: GardenInspection) {
    if (selection.kind !== 'recorded') return;
    guarded(async () => {
      const { event } = selection;
      correctionDirty.current = false;
      correctionValid.current = true;
      setInspection(selection);
      setCorrection({ key: `${event.id}:${event.eventVersion}:${crypto.randomUUID()}`, event });
      setPage('drafts');
    });
  }

  function handleSelection(kind: SelectionAction, selection: GardenInspection, surface?: Action['surface'], garden = metadata) {
    if (surface === 'full' && (kind === 'copy' || kind === 'startCorrection' || kind === 'attach')) closeFullCalendar();
    if (kind === 'copy') { beginCopy(selection); return; }
    if (kind === 'startCorrection') { startCorrection(selection); return; }
    if (kind === 'attach') {
      if (selection.kind === 'planned') {
        setAttachment(selection.task);
        setChooserOpen('choose');
        openDrafts();
      }
      return;
    }
    const task = selection.kind === 'planned' ? selection.task : undefined;
    const record = selection.kind === 'recorded' ? selection.event : undefined;
    const document = inspectionDocument(selection) ?? { name: garden.name, dimensions: garden.dimensions, beds: [] };
    setAction({ kind, garden: { ...garden, ...document }, title: record?.title ?? task?.title ?? garden.name,
      date: kind === 'done' ? dayKey() : record?.date ?? task?.plannedDate ?? selection.date,
      notes: record?.notes ?? task?.notes, record, task, surface });
  }

  function reviewCorrection() {
    request(() => void run(async () => {
      const problem = await corrector.current?.beforeLeaving();
      if (problem) throw new Error(problem);
      const event = correctionRef.current?.event;
      const current = corrector.current?.getCurrent();
      if (event && current) setAction({ kind: 'correct', garden: current, date: event.date, title: event.title, notes: event.notes });
    }));
  }

  function showResult(selection: GardenInspection, surface?: Action['surface']) {
    if (surface === 'editor') {
      setEditorCalendar(current => current && { ...current, day: selection.date, preview: selection });
    } else if (surface === 'full') {
      setFullSelection(current => current && { ...current, value: selection });
    } else {
      generation.current++;
      setReading(false);
      setInspection(selection);
      setGardenView(viewForInspection(selection));
      setPage('inspect');
    }
  }

  async function submit(details: TaskDetails, event: GardenEventDetails, target?: PlannedTask, actual?: SeedbedActual[]) {
    if (!action) return;
    const current = action.garden;
    const selected = draftRef.current;
    const source = selected && { draftId: selected.id, version: current.version, title: selected.title, garden: current };
    const requestKey = JSON.stringify([action, details, event, target?.id, target?.version, actual]);
    let created: GardenDraft | undefined;
    switch (action.kind) {
      case 'copy': {
        const value = await saveDraft(metadata.id, token(`draft:${requestKey}`), undefined, details.title, documentOf(current), token(requestKey));
        adoptDraft(value);
        created = value;
        setChooserOpen(false);
        setPage('drafts');
        break;
      }
      case 'rename': {
        if (!selected) break;
        const value = await saveDraft(metadata.id, selected.id, current.version, details.title, documentOf(current), token(requestKey));
        draftRef.current = value;
        setDraft(previous => previous && { ...previous, title: value.title });
        setDrafts(previous => previous.map(item => item.id === value.id ? { ...value, creatorLabel: item.creatorLabel } : item));
        editor.current?.adopt?.({ ...current, version: value.version });
        break;
      }
      case 'plan': {
        if (!source) break;
        const value = await planDraft(source, details, target, target?.id ?? token(`task:${requestKey}`), token(requestKey));
        setAttachment(undefined);
        setTasks(previous => [...previous.filter(item => item.id !== value.id), value]);
        break;
      }
      case 'done': {
        if (action.task) {
          const completed = await completePlan(action.task, event, token(requestKey), actual);
          setTasks(previous => previous.map(item => item.id === completed.id ? completed : item));
          if (isSeedbedOnlyActivity(completed.activityType)) {
            showResult({ kind: 'seedbed', date: completed.completedDate ?? event.date, task: completed }, action.surface);
          } else try {
            const recorded = await loadGardenEvent(current.id, completed.completionEventId!);
            showResult({ kind: 'recorded', date: recorded.date, event: recorded }, action.surface);
          } catch (problem) {
            fail(problem);
            showResult({ kind: 'planned', date: completed.plannedDate, task: completed }, action.surface);
          }
        } else if (source) {
          const recorded = await recordDraft(source, event, details.bedId, token(`event:${requestKey}`), token(requestKey));
          showResult({ kind: 'recorded', date: recorded.date, event: recorded }, action.surface);
        }
        break;
      }
      case 'correct': {
        const old = correctionRef.current?.event;
        if (!old) break;
        const recorded = await saveHistoricalEvent(metadata.id, {
          event: old, document: old.document, details: { date: old.date, title: old.title, notes: old.notes },
          kind: old.kind ?? 'layout', bedId: old.bedId,
        }, documentOf(current), event, old.id, token(requestKey));
        clearCorrection();
        showResult({ kind: 'recorded', date: recorded.date, event: recorded });
        break;
      }
      case 'revise':
      case 'cancel': {
        if (!action.task) break;
        const value = await revisePlan(action.task, details, token(requestKey), action.kind === 'cancel');
        setTasks(previous => previous.map(item => item.id === value.id ? value : item));
        showResult({ kind: 'planned', date: value.plannedDate, task: value }, action.surface);
        break;
      }
      case 'deleteRecord': {
        if (!action.record) break;
        await deleteHistoryEntry(current.id, action.record.id, action.record.eventVersion ?? 1, token(requestKey));
        if (action.surface === 'full') setFullSelection(undefined);
        const remaining = events.filter(value => value.id !== action.record!.id);
        setEvents(remaining);
        if (action.surface === 'editor') previewAtDate(action.date, remaining);
        else if (action.surface !== 'full') showDate(action.date, remaining);
        break;
      }
      case 'remove': {
        if (!selected) break;
        await removeDraft({ ...selected, version: current.version });
        closeEditorCalendar();
        draftRef.current = undefined;
        setDraft(undefined);
        setDrafts(previous => previous.filter(value => value.id !== selected.id));
        break;
      }
    }
    for (const prefix of ['', 'draft:', 'task:', 'event:']) tokens.current.delete(prefix + requestKey);
    if (action.surface === 'full') setFullRevision(value => value + 1);
    setAction(undefined);
    if (created) reviewRequestedPlan(created);
    void refresh(false, false);
  }

  const saveSeedbedAdjustment: SaveSeedbedAdjustment = async (requestId, details) => {
    const completed = await recordSeedbedAdjustment(metadata.id, requestId, details);
    setTasks(previous => [...previous.filter(item => item.id !== completed.id), completed]);
    showResult({ kind: 'seedbed', date: details.date, task: completed });
    void refresh(false, false);
  };

  const draftSave: GardenSession['save'] = async (current, document) => {
    const selected = draftRef.current;
    if (!selected) throw new Error(t('workspace.noDrafts'));
    const snapshot = documentOf(document);
    const key = JSON.stringify(['save', selected.id, current.version, snapshot]);
    const value = await saveDraft(metadata.id, selected.id, current.version, selected.title, snapshot, token(key));
    tokens.current.delete(key);
    draftRef.current = value;
    setDrafts(previous => previous.map(item => item.id === value.id ? { ...value, creatorLabel: item.creatorLabel } : item));
    return { ...current, ...value.document, version: value.version };
  };

  function draftSaved(current: SavedGarden) {
    if (draftRef.current) draftRef.current = { ...draftRef.current, document: documentOf(current), version: current.version };
  }

  function correctionSaved(current: SavedGarden) {
    correctionDirty.current = !!correctionRef.current && !sameDocument(current, correctionRef.current.event.document);
  }

  async function reloadDraft() {
    if (correctionRef.current) {
      leaveCorrection(() => {
        const old = correctionRef.current!;
        void run(async () => {
          const event = await loadGardenEvent(metadata.id, old.event.id);
          correctionDirty.current = false;
          correctionValid.current = true;
          setCorrection({ key: `${event.id}:${event.eventVersion}:${crypto.randomUUID()}`, event });
        });
      });
    } else if (draftRef.current) await run(async () => adoptDraft(await loadDraft(draftRef.current!.id)));
  }

  function chooseGardens() {
    guarded(async () => {
      if (correctionRef.current) leaveCorrection(() => { clearCorrection(); props.onChooseGardens(); });
      else props.onChooseGardens();
    });
  }

  function header(context: EditorHeaderContext = {}) {
    const choosingDraft = page === 'drafts' && !correction && (chooserOpen === 'choose' || !draft);
    const activeGardenDraft = page === 'drafts' && !correction && !choosingDraft && !context.back ? draft : undefined;
    const subtitle = activeGardenDraft ? t('workspace.draftHeader', {
      name: activeGardenDraft.title,
      date: formatDraftDate(activeGardenDraft.createdAt, locale),
    }) : correction ? t('workspace.correcting', { date: correction.event.date })
      : page === 'drafts' ? choosingDraft ? undefined : draft && context.title ? `${metadata.name} · ${draft.title}` : metadata.name
      : inspection.kind === 'planned' ? `${t('timeline.planned', { date: inspection.date })} · ${inspection.task.title}`
      : t(inspection.date === dayKey() ? 'workspace.current' : 'workspace.past', { date: inspection.date });
    const title = context.title ?? correction?.event.title ?? (page === 'drafts' && !choosingDraft ? draft?.title : undefined) ?? metadata.name;
    const subtitleParts = correction ? [subtitle, context.subtitle] : [context.subtitle, subtitle];
    return <WorkspaceHeader correction={!!correction} bed={!!context.back} title={title}
      subtitle={subtitleParts.filter(Boolean).join(' · ') || undefined} status={context.status} focusKey={context.focusKey}
      backLabel={context.backLabel} page={page} onPage={next => { if (next !== page) changePage(next); }} chooserOpen={!!chooserOpen}
      view={gardenView} onView={changeGardenView} viewBusy={page === 'inspect' && reading}
      onName={page === 'inspect' ? chooseGardens : page === 'drafts' && !correction && !choosingDraft && draft ? () => { if (action) request(() => { setAction(undefined); setChooserOpen(chooserOpen ? false : 'manage'); }); else setChooserOpen(chooserOpen ? false : 'manage'); } : undefined}
      onBack={context.back ? () => request(() => { closeEditorCalendar(); context.back!(); }) : chooseGardens}
      actions={context.actions} busy={busy || context.disabled} user={props.user} />;
  }

  function returnToDraft() {
    previewGeneration.current++;
    setPreviewReading(false);
    setEditorCalendar(current => current && { ...current, preview: undefined });
  }

  function toggleEditorCalendar(bedId?: string) {
    if (editorCalendar && editorCalendar.bedId === bedId) {
      if (action?.surface === 'editor') request(() => { setAction(undefined); closeEditorCalendar(); });
      else closeEditorCalendar();
    } else {
      returnToDraft();
      setEditorCalendar({ bedId, day: dayKey() });
    }
  }

  function toggleInspectionCalendar() {
    if (action?.surface === 'inspection') request(() => { setAction(undefined); setInspectionCalendar(false); });
    else setInspectionCalendar(value => !value);
  }

  async function preview(operation: () => Promise<GardenInspection>) {
    const id = ++previewGeneration.current;
    setPreviewReading(true);
    setError('');
    try {
      const value = await operation();
      if (alive.current && id === previewGeneration.current) {
        setEditorCalendar(current => current && { ...current, day: value.date, preview: value });
      }
    } catch (problem) {
      if (alive.current && id === previewGeneration.current) fail(problem);
    } finally {
      if (alive.current && id === previewGeneration.current) setPreviewReading(false);
    }
  }

  function previewAtDate(date: string, values = events) {
    if (parseDay(date)) void preview(() => readDate(metadata.id, date, values));
  }

  const entries = combineWork(tasks, events);
  const form = action && <TimelineDialog key={JSON.stringify([action.kind, action.garden.id, action.date, action.garden.version, action.task?.id, action.record?.id])}
    action={action.kind} garden={action.garden} title={action.title} date={action.date} notes={action.notes}
    bedId={action.bedId} task={action.task} inline={!!action.surface && ['copy', 'rename', 'plan', 'revise'].includes(action.kind)}
    planChoices={action.kind === 'plan' && !action.task ? tasks.filter(value => value.status === 'planned' && value.sourceDraftId === draft?.id) : []}
    onClose={() => setAction(undefined)} onSubmit={submit} />;
  const inline = action?.surface && ['copy', 'rename', 'plan', 'revise'].includes(action.kind) ? action.surface : undefined;

  const calendar: EditorCalendar = {
    open: !!editorCalendar,
    reviewing: inline === 'editor',
    preview: editorCalendar?.preview,
    seedbedEvents,
    toggle: toggleEditorCalendar,
    close: closeEditorCalendar,
    panel: editorCalendar && <GardenCalendar key={editorCalendar.bedId ?? 'garden'} day={editorCalendar.day} bedScoped={!!editorCalendar.bedId}
      entries={entries.filter(entry => !editorCalendar.bedId || !entry.bedId || entry.bedId === editorCalendar.bedId)}
      busy={busy || previewReading} reading={previewReading} refreshing={refreshing} onDay={previewAtDate} onToday={() => previewAtDate(dayKey())}
      onRefresh={() => void refresh(false, false)} onEntry={entry => void preview(() => readEntry(entry))}
      onFullCalendar={openFullCalendar}
      commands={<Button disabled={busy || previewReading} onClick={() => beginDraft('plan', editorCalendar.day, editorCalendar.bedId, undefined, 'editor')}>{t('timeline.plan')}</Button>}
      selectionActions={editorCalendar.preview && <TimelineSelectionActions inspection={editorCalendar.preview} busy={busy || previewReading}
        onReturn={returnToDraft} onAction={(kind, selection) => handleSelection(kind, selection, 'editor')} />}
      form={inline === 'editor' ? form : undefined} />,
  };

  const editorSession: GardenSession = {
    renderHeader: header, onDraftActions: () => setChooserOpen('manage'), onGardenSettings: () => request(() => setSettings(true)), bridge: editor, calendar,
    onValidityChange: () => {}, busy, historyRevision: JSON.stringify(events.map(event => [event.id, event.eventVersion, event.deleted])), save: draftSave, isolated: true, onSaveError,
    view: gardenView,
  };
  const correctionSession: GardenSession = {
    renderHeader: header, busy,
    primaryAction: <Button disabled={busy || !!action} onClick={reviewCorrection}>{t('timeline.saveCorrection')}</Button>,
    secondaryAction: <Button variant="secondary" disabled={busy} onClick={() => leaveCorrection(() => { clearCorrection(); setPage('inspect'); })}>
      {t('workspace.cancelCorrection')}
    </Button>,
    draftActionsLabel: t('timeline.reload'), onDraftActions: () => void reloadDraft(), bridge: corrector,
    onValidityChange: valid => { correctionValid.current = valid; },
    save: async (current, document) => ({ ...current, ...document, version: current.version + 1 }),
    isolated: true, bedId: correction?.event.bedId, hasLocalChanges: () => correctionDirty.current,
  };
  const editorActive = props.active !== false && !fullOpen && !busy && page === 'drafts' && !correction && !action && !settings && !discard && !chooserOpen;
  const editorHidden = fullOpen || !!action || !!settings || !!discard || !!chooserOpen;
  const fullOverlay = (fullSelection || inline === 'full') && <EditorScreen toolbar={null}
    header={<PageHeader title={t('timeline.calendar')} subtitle={fullSelection?.garden.name ?? metadata.name}
      back={{ label: t('workspace.backWork'), onClick: () => { if (inline === 'full') request(() => setAction(undefined)); else setFullSelection(undefined); } }}
      actions={<><ThemeToggle /><WorkspaceNav user={props.user} /></>} />}>
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      {fullSelection && <TimelinePreview inspection={fullSelection.value}
        seedbedEvents={fullSelection.garden.id === metadata.id ? seedbedEvents : undefined} />}
      <div className={fullSelection ? 'max-h-[55%] min-h-0 shrink-0 overflow-y-auto border-t border-stone-200 p-4 lg:max-h-none lg:w-80 lg:border-t-0 lg:border-l xl:w-96 dark:border-stone-800' : 'min-h-0 flex-1 overflow-y-auto p-4'}>
        <div className="mx-auto max-w-xl">
          {inline === 'full' ? form : fullSelection && <TimelineSelectionActions inspection={fullSelection.value} busy={busy}
            manageLayout={fullSelection.garden.id === metadata.id}
            onAction={(kind, value) => handleSelection(kind, value, 'full', fullSelection.garden)} />}
        </div>
      </div>
    </div>
  </EditorScreen>;

  return <div style={{ height: viewport.heightPx }} className="flex min-h-0 flex-col overflow-hidden bg-stone-50 text-stone-900 dark:bg-stone-950 dark:text-stone-100">
    {(error || (draftError && !editorActive)) && <div role="alert" className="flex shrink-0 items-center gap-2 bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
      <span className="min-w-0 flex-1">{error || draftError}</span>
      <button type="button" className="min-h-11 shrink-0 cursor-pointer px-2 underline" disabled={refreshing}
        onClick={() => { setError(''); void refresh(); }}>{t('timeline.refresh')}</button>
    </div>}
    <FieldScope prefix={page === 'inspect' && !fullOpen ? '' : 'hidden-inspection-'}>
      <div hidden={page !== 'inspect' || fullOpen} inert={page !== 'inspect' || fullOpen} className="min-h-0 flex-1">
        <GardenInspectionPage renderHeader={header} inspection={inspection} view={gardenView} busy={busy || reading} loading={!workLoaded || reading} onDrafts={openDrafts} onSettings={() => request(() => setSettings(true))}
          seedbedEvents={seedbedEvents} seedbedError={seedbedError} onRefreshSeedbed={() => void refresh(false, false)} onSaveSeedbedAdjustment={saveSeedbedAdjustment}
          onAction={(kind, value) => {
            if (kind === 'revise') setInspectionCalendar(true);
            handleSelection(kind, value, 'inspection');
          }}
          onCalendar={toggleInspectionCalendar}
          calendar={inspectionCalendar && <GardenCalendar day={inspection.date} entries={entries} busy={busy || reading} reading={reading} refreshing={refreshing}
            onDay={showDate} onToday={() => showDate(dayKey())} onRefresh={() => void refresh()} onEntry={entry => openActivity(() => readEntry(entry), entry.task?.activityType)}
            onFullCalendar={openFullCalendar}
            selectionActions={<TimelineSelectionActions inspection={inspection} busy={busy || reading}
              onAction={(kind, value) => handleSelection(kind, value, 'inspection')} />}
            form={inline === 'inspection' ? form : undefined} />} />
      </div>
    </FieldScope>
    <FieldScope prefix={page === 'drafts' && !fullOpen ? '' : 'hidden-editor-'}>
      <div hidden={page !== 'drafts' || fullOpen} inert={page !== 'drafts' || fullOpen} className="flex min-h-0 flex-1 flex-col">
        {attachment && !correction && action?.task?.id !== attachment.id && <div className="flex shrink-0 items-center gap-2 bg-amber-50 px-3 text-sm dark:bg-amber-950">
          <p className="min-w-0 flex-1 break-words">{t('workspace.attach')} · {attachment.title}</p>
          <button type="button" className="min-h-11 cursor-pointer px-2 underline" onClick={() => setAttachment(undefined)}>{t('timeline.cancel')}</button>
        </div>}
        {requestedPlan && <div className="flex shrink-0 items-center gap-2 bg-amber-50 px-3 text-sm dark:bg-amber-950">
          <p className="min-w-0 flex-1 break-words">{t('workspace.choosePlanDraft')}</p>
          <button type="button" className="min-h-11 cursor-pointer px-2 underline" onClick={() => setRequestedPlan(undefined)}>{t('timeline.cancel')}</button>
        </div>}
        <div className="min-h-0 flex-1">
          <GardenDraftPage active={page === 'drafts' && !fullOpen && props.active !== false} chooserMode={chooserOpen} userId={props.user.id} header={header()} drafts={drafts}
            selectedId={draft?.id} correction={correction} busy={busy || !!action} loaded={loaded} form={inline === 'picker' ? form : undefined}
            plans={tasks.filter(value => value.status === 'planned' && value.sourceDraftId === draft?.id)}
            onChoose={chooseDraft} onNew={() => beginCopy()} onDuplicate={() => beginCopy(undefined, true)}
            onRename={() => beginDraft('rename', dayKey(), undefined, undefined, 'picker')} onRemove={() => beginDraft('remove')}
            onRecord={() => beginDraft('done')} onInspect={task => { setPage('inspect'); setInspectionCalendar(true); openActivity(() => readTask(task), task.activityType); }}
            editor={draft && <GardenPage {...props} key={`${draft.id}:${editorRevision}`} garden={{ ...metadata, ...draft.document, version: draft.version }}
              session={editorSession} active={editorActive} onSaved={draftSaved} onChooseGardens={chooseGardens}
              pickerOpen={props.pickerOpen || editorHidden} onReload={reloadDraft} onDiscardChanges={() => void reloadDraft()} />}
            correctionEditor={correction && <GardenPage {...props} key={correction.key} garden={{ ...metadata, ...correction.event.document, version: 1 }}
              session={correctionSession} active={props.active !== false && page === 'drafts' && !editorHidden}
              onSaved={correctionSaved} onChooseGardens={chooseGardens} pickerOpen={props.pickerOpen || editorHidden}
              onReload={reloadDraft} onDiscardChanges={() => leaveCorrection(() => { clearCorrection(); setPage('inspect'); })} />} />
        </div>
      </div>
    </FieldScope>
    {fullVisit && <FieldScope prefix={fullOpen ? '' : 'hidden-full-calendar-'}>
      <div data-workspace-screen="calendar" hidden={!fullOpen} inert={!fullOpen} className="min-h-0 flex-1 [--editor-height:100%]">
        <CalendarPage user={props.user} garden={actualGarden}
          active={fullOpen && props.active !== false} backLabel={props.fullCalendar?.backLabel ?? t('editor.backGarden')} onBack={closeFullCalendar}
          timeline={{ revision: fullRevision, load: loadTimelineWork, initialDay: editorCalendar?.day ?? inspection.date,
            onEntry: openFullEntry, onPlan: planFromFull, overlay: fullOverlay }} />
      </div>
    </FieldScope>}
    {action && !inline && form}
    {discard && <Sheet title={t('timeline.discardTitle')} onClose={() => setDiscard(undefined)}>
      <div className="space-y-3"><p>{t('timeline.discardHelp')}</p>
        <Button variant="danger" onClick={() => { const next = discard.run; setDiscard(undefined); next(); }}>{t('timeline.discard')}</Button>
        <Button variant="secondary" onClick={() => setDiscard(undefined)}>{t('timeline.stay')}</Button>
      </div>
    </Sheet>}
    {settings && <GardenSettingsDialog garden={metadata} userId={props.user.id} onClose={() => setSettings(false)}
      onSaved={value => { setMetadata(value); props.onSaved(value); }}
      onDelete={props.onDeleteGarden ? async value => {
        if (correctionRef.current && (correctionDirty.current || !correctionValid.current)) throw new Error(t('timeline.discardHelp'));
        await flushDraft();
        await props.onDeleteGarden!(value);
      } : undefined} onReload={async () => {
      if (correctionRef.current && (correctionDirty.current || !correctionValid.current)) throw new Error(t('timeline.discardHelp'));
      await flushDraft();
      setSettings(false);
      await props.onReload();
    }} />}
  </div>;
}
