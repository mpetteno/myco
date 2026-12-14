import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ComponentProps } from 'react';

import type { GardenDraft, GardenDraftSummary, PlannedTask } from '@/domain/activities/gardenTimeline';
import { documentOf, formatDraftDate, sameDocument, latestRecorded } from '@/domain/activities/gardenTimeline';
import { combineWork, isWorkOnlyCompletion } from '@/domain/activities/workModel';
import type { WorkEntry, WorkEvent, TaskDetails } from '@/domain/activities/workModel';
import type { GardenDocument, SavedGarden } from '@/domain/gardens/gardenDocument';
import type { Composter } from '@/domain/layout/composter';
import { noteTargets } from '@/domain/notes/noteModel';
import type { NoteTarget } from '@/domain/notes/noteModel';
import type { GardenEventDetails, GardenEventSnapshot } from '@/domain/records/gardenHistory';
import { dayKey, parseDay } from '@/domain/records/gardenHistory';
import { lifecycleStatistics } from '@/domain/records/plantOutcomes';
import type { PlantOutcomeInput } from '@/domain/records/plantOutcomes';
import { isSeedbedOnlyActivity } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedActual, SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { GardenCalendar } from '@/features/actual-state/GardenCalendar';
import type { BedFocus, GardenCorrection, GardenInspection } from '@/features/actual-state/gardenInspection';
import { inspectionDocument } from '@/features/actual-state/gardenInspection';
import { GardenInspectionPage } from '@/features/actual-state/GardenInspectionPage';
import type { HistoryDraftBridge } from '@/features/actual-state/historyDraft';
import { saveHistoricalEvent, deleteHistoryEntry } from '@/features/actual-state/historyEditingRepository';
import { loadGardenEvent } from '@/features/actual-state/historyRepository';
import { PlantStatistics } from '@/features/actual-state/PlantStatistics';
import { TimelineDialog } from '@/features/actual-state/TimelineDialog';
import type { TimelineAction } from '@/features/actual-state/TimelineDialog';
import { TimelinePreview } from '@/features/actual-state/TimelinePreview';
import {
  listDrafts,
  loadDraft,
  saveDraft,
  removeDraft,
  setDraftClosed,
  loadPlannedTask,
  loadTimelineWork,
  revisePlan,
  completePlan,
  recordDraft,
  recordPlantOutcome,
  timelineError,
} from '@/features/actual-state/timelineRepository';
import { TimelineSelectionActions } from '@/features/actual-state/TimelineSelectionActions';
import type { SelectionAction } from '@/features/actual-state/TimelineSelectionActions';
import { CalendarPage } from '@/features/calendar/CalendarPage';
import { useCalendarToday } from '@/features/calendar/useHarvestCalendar';
import { useCatalogueText } from '@/features/catalogue/localization/CatalogueTranslationsProvider';
import { describeComposterChange } from '@/features/composters/composterActivity';
import type { ComposterChange } from '@/features/composters/composterActivity';
import { saveActualComposters } from '@/features/composters/composterRepository';
import { DraftActions } from '@/features/drafts/DraftActions';
import { useDraftHistory } from '@/features/drafts/draftHistory';
import { DraftHistoryPanel } from '@/features/drafts/DraftHistoryPanel';
import { GardenDraftPage } from '@/features/drafts/GardenDraftPage';
import { loadGarden } from '@/features/gardens/gardenRepository';
import { readGardenView, writeGardenView } from '@/features/gardens/workspaceSession';
import type { GardenWorkspacePage, GardenWorkspaceView } from '@/features/gardens/workspaceSession';
import { GardenPage } from '@/features/layout-editor/garden/GardenPage';
import type { GardenSession } from '@/features/layout-editor/garden/GardenPage';
import { GardenNotes } from '@/features/notes/GardenNotes';
import { DraftActivityPlanner } from '@/features/planning/DraftActivityPlanner';
import { clearDraftPlan } from '@/features/planning/draftPlanStorage';
import { loadRecordedSeedbed, recordSeedbedAdjustment } from '@/features/seedbed/recordedSeedbedRepository';
import type { SaveSeedbedAdjustment } from '@/features/seedbed/RecordedSeedbedView';
import { storageErrorText, storageError } from '@/shared/errors/gardenErrors';
import { useChanged } from '@/shared/hooks/useChanged';
import { useLatest } from '@/shared/hooks/useLatest';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useVisualViewport } from '@/shared/hooks/useVisualViewport';
import { useI18n } from '@/shared/i18n/I18nProvider';
import {
  WorkspaceNav,
  useWorkspaceNavigation,
  useWorkspaceBeforeSignOut,
} from '@/shared/navigation/WorkspaceNavigation';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { Button } from '@/shared/ui/Button';
import { outlinedCard } from '@/shared/ui/classNames';
import { EditorScreen } from '@/shared/ui/EditorScreen';
import { FieldScope } from '@/shared/ui/FieldScope';
import { PageHeader } from '@/shared/ui/PageHeader';
import { Sheet } from '@/shared/ui/Sheet';

import type { GardenSettingsOptions } from './GardenSettingsPanel';
import { PhoneActivityDetail } from './PhoneActivities';
import { PhoneGardenWorkspace } from './PhoneGardenWorkspace';
import { WorkspaceHeader } from './WorkspaceHeader';
import type { EditorHeaderContext } from './WorkspaceHeader';

type Props = Omit<ComponentProps<typeof GardenPage>, 'session'> & {
  onCurrentState?: (garden: SavedGarden) => void;
  fullCalendar?: { active: boolean; onBack: () => void; backLabel: string };
};

type Action = {
  kind: TimelineAction;
  garden: SavedGarden;
  title: string;
  date: string;
  notes?: string;
  manualTitle?: string;
  manualDate?: string;
  activityFocus?: string;
  task?: PlannedTask;
  record?: Extract<GardenInspection, { kind: 'recorded' }>['event'];
  bedId?: string;
  surface?: 'picker' | 'inspection' | 'full' | 'phone';
};

async function readEntry(entry: WorkEntry): Promise<GardenInspection> {
  if (entry.task && (!entry.event || entry.task.areaId)) return readTask(entry.task);
  if (entry.event)
    return { kind: 'recorded', date: entry.date, event: await loadGardenEvent(entry.gardenId, entry.event.id) };
  return { kind: 'empty', date: entry.date };
}

function readPhoneActivity(entry: WorkEntry) {
  return entry.task ? readTask(entry.task) : readEntry(entry);
}

async function readTask(task: PlannedTask): Promise<GardenInspection> {
  const latest = await loadPlannedTask(task.id);
  if (latest.status === 'completed' && latest.completionEventId) {
    const event = await loadGardenEvent(task.gardenId, latest.completionEventId);
    return { kind: 'recorded', date: event.date, event, task: latest };
  }
  if (latest.status === 'completed' && isSeedbedOnlyActivity(latest.activityType)) {
    return { kind: 'seedbed', date: latest.completedDate ?? latest.plannedDate, task: latest };
  }
  if (latest.status === 'completed' && isWorkOnlyCompletion(latest)) {
    return { kind: 'work', date: latest.completedDate ?? latest.plannedDate, task: latest };
  }
  return { kind: 'planned', date: latest.plannedDate, task: latest };
}

async function readDate(gardenId: string, date: string, events: readonly WorkEvent[]): Promise<GardenInspection> {
  const latest = latestRecorded(events, date);
  return latest
    ? { kind: 'recorded', date, event: await loadGardenEvent(gardenId, latest.id) }
    : { kind: 'empty', date };
}

function viewForInspection(inspection: GardenInspection): GardenWorkspaceView {
  return inspection.kind === 'seedbed' ||
    (inspection.kind === 'planned' && isSeedbedOnlyActivity(inspection.task.activityType))
    ? 'seedbed'
    : 'layout';
}

function areaActivityBed(inspection: GardenInspection): BedFocus | undefined {
  const task = inspection.kind === 'planned' || inspection.kind === 'recorded' ? inspection.task : undefined;
  const bedId =
    inspection.kind === 'recorded' && inspection.event.plantOutcome
      ? inspection.event.bedId
      : task?.areaId
        ? task.bedId
        : undefined;
  return bedId ? inspectionDocument(inspection)?.beds.find((bed) => bed.id === bedId) : undefined;
}

export function GardenTimelinePage(props: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [notes, setNotes] = useState<{
    target?: NoteTarget;
    defaultTarget?: NoteTarget;
    startInForm?: boolean;
    backLabel?: string;
  }>();
  const [externalNoteRevision, setExternalNoteRevision] = useState(0);
  const notesOrigin = useRef<HTMLElement>(null);

  function openNotes(location: NonNullable<typeof notes>, origin?: HTMLElement) {
    notesOrigin.current = origin ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setNotes(location);
  }

  useLayoutEffect(() => {
    if (notes || !notesOrigin.current) return;
    const origin = notesOrigin.current;
    notesOrigin.current = null;
    if (origin.isConnected && !origin.closest('[hidden], [inert]')) origin.focus({ preventScroll: true });
  }, [notes]);

  const navigation = useWorkspaceNavigation();
  const viewport = useVisualViewport();
  const phone = usePhoneLayout();
  const [initialView] = useState(() => readGardenView(props.user.id, props.garden.id));
  const [phoneVisited, setPhoneVisited] = useState(phone);
  if (phone && !phoneVisited) setPhoneVisited(true);
  const [phoneInspection, setPhoneInspection] = useState<{ bedId?: string; composterId?: string } | undefined>(() =>
    phone && initialView?.phoneMap ? {} : undefined,
  );
  const [phoneBedEdit, setPhoneBedEdit] = useState<BedFocus>();
  const [bedDraftError, setBedDraftError] = useState<string>();
  const [metadata, setMetadata] = useState(props.garden);
  const [actualGarden, setActualGarden] = useState(() => ({ ...props.garden, beds: [] as SavedGarden['beds'] }));
  const [actualRecord, setActualRecord] = useState<GardenEventSnapshot>();
  const [actualReadError, setActualReadError] = useState(false);
  const [actualAttempt, setActualAttempt] = useState(0);
  const [page, setPage] = useState<GardenWorkspacePage>(initialView?.page ?? 'inspect');
  const [gardenView, setGardenView] = useState<GardenWorkspaceView>(initialView?.view ?? 'layout');
  const [inspection, setInspection] = useState<GardenInspection>({ kind: 'empty', date: dayKey() });
  const [activityReturn, setActivityReturn] = useState<{ date: string; view: GardenWorkspaceView; bed?: BedFocus }>();
  const inspectionRef = useLatest(inspection);
  const [drafts, setDrafts] = useState<readonly GardenDraftSummary[]>([]);
  const [tasks, setTasks] = useState<readonly PlannedTask[]>([]);
  const [events, setEvents] = useState<readonly WorkEvent[]>([]);
  const [seedbedEvents, setSeedbedEvents] = useState<readonly SeedbedEvent[]>();
  const [seedbedError, setSeedbedError] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [draftListError, setDraftListError] = useState('');
  const [workLoaded, setWorkLoaded] = useState(false);
  const [workError, setWorkError] = useState(false);
  const pendingDraftIds = new Set(tasks.filter((task) => task.status === 'planned').map((task) => task.sourceDraftId));
  const closableDraftIds = new Set<string>();
  if (workLoaded && !workError) {
    for (const task of tasks) {
      if (task.status === 'completed' && task.sourceDraftId && !pendingDraftIds.has(task.sourceDraftId))
        closableDraftIds.add(task.sourceDraftId);
    }
  }
  const [draft, setDraft] = useState<GardenDraft>();
  const [restoreDraftId, setRestoreDraftId] = useState(initialView?.draftId);
  const [inspectionBed, setInspectionBed] = useState<BedFocus>();
  const [bedToOpen, setBedToOpen] = useState<{ id: string }>();
  const draftPickerBed = useRef<string>(undefined);
  const [editorRevision, setEditorRevision] = useState(0);
  const [correction, setCorrection] = useState<GardenCorrection>();
  const draftRef = useRef<GardenDraft>(undefined);
  const correctionRef = useLatest(correction);
  const editor = useRef<HistoryDraftBridge>(null);
  const corrector = useRef<HistoryDraftBridge>(null);
  const correctionDirty = useRef(false);
  const correctionValid = useRef(true);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [action, setAction] = useState<Action>();
  const [chooserOpen, setChooserOpen] = useState(false);
  const [draftActionsOpen, setDraftActionsOpen] = useState(false);
  const [inspectionCalendar, setInspectionCalendar] = useState(false);
  const [historyRequested, setHistoryRequested] = useState(false);
  const requestHistory = useCallback(() => setHistoryRequested(true), []);
  const historyRevision = JSON.stringify(events.map((event) => [event.id, event.eventVersion, event.deleted]));
  const today = useCalendarToday(props.active !== false);
  const draftHistory = useDraftHistory(metadata.id, historyRevision, historyRequested, today);
  const [localFullOpen, setLocalFullOpen] = useState(false);
  const [fullVisit, setFullVisit] = useState(false);
  const [fullRevision, setFullRevision] = useState(0);
  const [fullSelection, setFullSelection] = useState<{
    garden: SavedGarden;
    value: GardenInspection;
    entry: WorkEntry;
  }>();
  const fullOpen = props.fullCalendar?.active ?? localFullOpen;
  const fullOpenRef = useLatest(fullOpen);
  const [requestedPlan, setRequestedPlan] = useState<{ date: string; title?: string }>();
  const [discard, setDiscard] = useState<{ run: () => void }>();
  const [draftError, setDraftError] = useState<string | null>(null);
  const onSaveError = useCallback((value: string | null) => setDraftError(value), []);
  const busyRef = useRef(false);
  const generation = useRef(0);
  const fullGeneration = useRef(0);
  const refreshGeneration = useRef(0);
  const draftListGeneration = useRef(0);
  const alive = useRef(true);
  const tokens = useRef(new Map<string, string>());

  const openDraftId = page === 'drafts' && !chooserOpen && !correction ? draft?.id : undefined;
  const phoneMap = !!phoneInspection && !phoneInspection.composterId;
  useLayoutEffect(() => {
    if (page === 'drafts' && restoreDraftId) return;
    writeGardenView(props.user.id, props.garden.id, { page, view: gardenView, draftId: openDraftId, phoneMap });
  }, [props.user.id, props.garden.id, page, gardenView, openDraftId, phoneMap, restoreDraftId]);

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
    setError(storageErrorText(failure, t));
  }

  async function run(operation: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError('');
    try {
      await operation();
    } catch (problem) {
      if (alive.current) fail(problem);
    } finally {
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
    request(
      () =>
        void run(async () => {
          await flushDraft();
          await operation();
        }),
    );
  }

  useEffect(() => {
    alive.current = true;
    void refresh({ initial: true });
    return () => {
      alive.current = false;
      generation.current++;
      fullGeneration.current++;
      refreshGeneration.current++;
      draftListGeneration.current++;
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
  }, [correctionRef]);

  useWorkspaceBeforeSignOut(async () => {
    if (correctionRef.current) {
      const problem = await corrector.current?.beforeLeaving();
      if (problem) return problem;
      if (correctionDirty.current || !correctionValid.current) return t('timeline.discardHelp');
    }
    return (await editor.current?.beforeLeaving()) ?? null;
  });

  async function inspect(operation: () => Promise<GardenInspection>, onSelection?: (value: GardenInspection) => void) {
    const id = ++generation.current;
    setReading(true);
    setError('');
    try {
      const next = await operation();
      if (alive.current && id === generation.current) {
        setInspection(next);
        onSelection?.(next);
      }
    } catch (problem) {
      if (alive.current && id === generation.current) fail(problem);
    } finally {
      if (alive.current && id === generation.current) setReading(false);
    }
  }

  function showDate(date: string, values = events) {
    if (parseDay(date))
      void inspect(
        () => readDate(metadata.id, date, values),
        () => setActivityReturn(undefined),
      );
  }

  function openActivity(
    operation: () => Promise<GardenInspection>,
    activity?: PlannedTask['activityType'],
    keepBed?: BedFocus,
    { fromCalendar = false }: { fromCalendar?: boolean } = {},
  ) {
    void inspect(operation, (next) => {
      setActivityReturn(
        fromCalendar ? (activityReturn ?? { date: inspection.date, view: gardenView, bed: inspectionBed }) : undefined,
      );
      setGardenView(activity && isSeedbedOnlyActivity(activity) ? 'seedbed' : 'layout');
      setInspectionBed(areaActivityBed(next) ?? inspectionDocument(next)?.beds.find((bed) => bed.id === keepBed?.id));
    });
  }

  function returnToCalendarDay(date: string) {
    if (!activityReturn) return showDate(date);
    void inspect(
      () => readDate(metadata.id, date, events),
      () => {
        setGardenView(activityReturn.view);
        setInspectionBed(activityReturn.bed);
        setActivityReturn(undefined);
      },
    );
  }

  function showCalendarRecord(event: WorkEvent) {
    void inspect(
      async () => ({ kind: 'recorded', date: event.date, event: await loadGardenEvent(metadata.id, event.id) }),
      () => {
        if (activityReturn) setInspectionBed(activityReturn.bed);
        setActivityReturn(undefined);
        setGardenView('layout');
      },
    );
  }

  async function refreshDraftList() {
    const id = ++draftListGeneration.current;
    setDraftListError('');
    try {
      const summaries = await listDrafts(metadata.id);
      if (!alive.current || id !== draftListGeneration.current) return;
      const remembered = summaries.find((value) => value.id === restoreDraftId && !value.closedAt);
      let restored: GardenDraft | undefined;
      if (remembered) {
        try {
          const value = await loadDraft(remembered.id);
          if (value.gardenId === metadata.id && !value.closedAt) restored = value;
        } catch {
          // The picker remains available when the remembered draft cannot be opened.
        }
      }
      if (!alive.current || id !== draftListGeneration.current) return;
      setDrafts(summaries);
      if (restored) adoptDraft(restored);
      setRestoreDraftId(undefined);
      setLoaded(true);
    } catch (problem) {
      if (!alive.current || id !== draftListGeneration.current) return;
      const failure = timelineError(problem);
      setDraftListError(storageErrorText(failure, t));
    }
  }

  async function refresh({
    initial = false,
    updateInspection = true,
    inspectCurrentLayout = false,
  }: { initial?: boolean; updateInspection?: boolean; inspectCurrentLayout?: boolean } = {}) {
    const id = ++refreshGeneration.current;
    const inspectionRequest = generation.current;
    setRefreshing(true);
    void refreshDraftList();
    const [work, seedbed] = await Promise.allSettled([
      loadTimelineWork([metadata.id]),
      loadRecordedSeedbed(metadata.id),
    ]);
    if (!alive.current || id !== refreshGeneration.current) return;
    setRefreshing(false);
    if (seedbed.status === 'fulfilled') setSeedbedEvents(seedbed.value);
    setSeedbedError(seedbed.status === 'rejected');
    setWorkLoaded(true);
    setWorkError(work.status === 'rejected');
    if (work.status === 'rejected') {
      fail(work.reason);
      return;
    }
    setTasks(work.value.tasks);
    setEvents(work.value.events);
    if (!updateInspection || inspectionRequest !== generation.current) return;
    const selected = inspectionRef.current;
    if (inspectCurrentLayout) await inspect(() => readDate(metadata.id, dayKey(), work.value.events));
    else if (initial || selected.kind === 'empty') showDate(selected.date, work.value.events);
    else if (
      selected.kind === 'recorded' &&
      work.value.events.some((value) => value.id === selected.event.id && !value.deleted)
    ) {
      void inspect(async () => ({ ...selected, event: await loadGardenEvent(metadata.id, selected.event.id) }));
    } else if (selected.kind === 'planned' || selected.kind === 'seedbed') void inspect(() => readTask(selected.task));
    else showDate(selected.date, work.value.events);
  }

  const currentEvent = latestRecorded(events);
  useEffect(() => {
    if (!workLoaded || workError) return;
    let cancelled = false;
    const actual = currentEvent ? loadGardenEvent(metadata.id, currentEvent.id) : Promise.resolve(undefined);
    void actual
      .then((event) => {
        if (cancelled) return;
        const document = event?.document ?? { dimensions: metadata.dimensions, beds: [] };
        const recorded = { ...metadata, ...document, name: metadata.name };
        setActualGarden(recorded);
        setActualRecord(event);
        setActualReadError(false);
        props.onCurrentState?.(recorded);
      })
      .catch((problem) => {
        if (cancelled) return;
        setActualReadError(true);
        if (!phone) fail(problem);
      });
    return () => {
      cancelled = true;
    };
  }, [
    currentEvent?.id,
    currentEvent?.eventVersion,
    metadata,
    props.onCurrentState,
    workLoaded,
    workError,
    actualAttempt,
    phone,
  ]);

  function refreshPhone() {
    setActualAttempt((value) => value + 1);
    void refresh();
  }

  function adoptDraft(value: GardenDraft, bedId?: string) {
    setError('');
    draftRef.current = value;
    setDraft(value);
    setBedToOpen(bedId && value.document.beds.some((bed) => bed.id === bedId) ? { id: bedId } : undefined);
    setEditorRevision((previous) => previous + 1);
    setDrafts((previous) => [
      ...previous.filter((item) => item.id !== value.id),
      { ...value, creatorLabel: value.creatorLabel ?? previous.find((item) => item.id === value.id)?.creatorLabel },
    ]);
  }

  function reviewRequestedPlan(value: GardenDraft) {
    if (!requestedPlan) return;
    setAction({
      kind: 'plan',
      garden: { ...metadata, ...value.document, version: value.version },
      title: requestedPlan.title ?? value.title,
      manualTitle: requestedPlan.title,
      manualDate: requestedPlan.date,
      date: requestedPlan.date,
    });
    setRequestedPlan(undefined);
  }

  function chooseDraft(id: string) {
    if (!id) return;
    if (drafts.some((value) => value.id === id && value.closedAt)) return;
    if (id === draftRef.current?.id) {
      if (draftPickerBed.current) {
        const bedId = draftPickerBed.current;
        const document = editor.current?.getCurrent() ?? draftRef.current.document;
        if (document.beds.some((bed) => bed.id === bedId)) {
          setBedDraftError(undefined);
          setBedToOpen({ id: bedId });
        } else if (phoneBedEdit?.id === bedId) {
          setBedDraftError(t('phone.draftMissingBed', { name: phoneBedEdit.name }));
          return;
        }
        draftPickerBed.current = undefined;
      }
      setChooserOpen(false);
      if (requestedPlan) {
        beginDraft('plan', requestedPlan.date, undefined, requestedPlan.title, undefined, requestedPlan.date);
        setRequestedPlan(undefined);
      }
      return;
    }
    guarded(async () => {
      const value = await loadDraft(id);
      if (value.closedAt) {
        setDrafts((previous) =>
          previous.map((item) => (item.id === value.id ? { ...value, creatorLabel: item.creatorLabel } : item)),
        );
        throw new Error(t('workspace.draftReopenRequired'));
      }
      if (
        phoneBedEdit &&
        draftPickerBed.current === phoneBedEdit.id &&
        !value.document.beds.some((bed) => bed.id === phoneBedEdit.id)
      ) {
        setBedDraftError(t('phone.draftMissingBed', { name: phoneBedEdit.name }));
        return;
      }
      setBedDraftError(undefined);
      adoptDraft(value, draftPickerBed.current);
      draftPickerBed.current = undefined;
      setChooserOpen(false);
      reviewRequestedPlan(value);
    });
  }

  function changeDraftClosed(target: GardenDraftSummary, closed: boolean) {
    guarded(async () => {
      const current = closed && draftRef.current?.id === target.id ? draftRef.current : target;
      const updated = await setDraftClosed(current, closed);
      if (closed && draftRef.current?.id === updated.id) {
        draftRef.current = undefined;
        setDraft(undefined);
        setBedToOpen(undefined);
      }
      setDrafts((previous) =>
        previous.map((item) => (item.id === updated.id ? { ...updated, creatorLabel: item.creatorLabel } : item)),
      );
      void refresh({ updateInspection: false });
    });
  }

  function openFullCalendar() {
    setFullVisit(true);
    if (props.onOpenCalendar) props.onOpenCalendar();
    else setLocalFullOpen(true);
  }

  function openCalendarFromMenu() {
    void run(async () => {
      await flushDraft();
      setAction(undefined);
      openFullCalendar();
    });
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
      phone ? readPhoneActivity(entry) : readEntry(entry),
      entry.gardenId === metadata.id ? Promise.resolve(metadata) : loadGarden(entry.gardenId),
    ]);
    if (alive.current && fullOpenRef.current && id === fullGeneration.current)
      setFullSelection({ garden, value, entry });
  }

  if (fullOpen && !fullVisit) setFullVisit(true);
  if (useChanged([fullOpen]) && !fullOpen) {
    setAction((current) => (current?.surface === 'full' ? undefined : current));
    setFullSelection(undefined);
  }
  useEffect(() => {
    // An entry still being read must not be selected in a calendar that has been closed.
    if (!fullOpen) fullGeneration.current++;
  }, [fullOpen]);

  function planFromFull(date: string, title?: string) {
    if (draftRef.current) {
      const bedId =
        page === 'drafts' && gardenView === 'layout' ? (editor.current?.getEditingBedId?.() ?? undefined) : undefined;
      beginDraft('plan', date, bedId, title, 'full', date);
    } else {
      setRequestedPlan({ date, title });
      draftPickerBed.current = undefined;
      setChooserOpen(true);
      setPage('drafts');
      closeFullCalendar();
    }
  }

  function openDrafts(bedId?: string) {
    setPhoneInspection(undefined);
    setPhoneBedEdit(undefined);
    setBedDraftError(undefined);
    draftPickerBed.current = bedId;
    setChooserOpen(true);
    setPage('drafts');
  }

  function editPhoneBed(bed: BedFocus) {
    guarded(async () => {
      const current = editor.current?.getCurrent() ?? draftRef.current?.document;
      const canOpen = current?.beds.some((item) => item.id === bed.id);
      setPhoneBedEdit(bed);
      setBedDraftError(undefined);
      setGardenView('layout');
      setPhoneInspection(undefined);
      draftPickerBed.current = canOpen ? undefined : bed.id;
      setBedToOpen(canOpen ? { id: bed.id } : undefined);
      setChooserOpen(!canOpen);
      setPage('drafts');
    });
  }

  function returnToPhoneRecap() {
    draftPickerBed.current = undefined;
    setBedToOpen(undefined);
    setChooserOpen(false);
    setPhoneBedEdit(undefined);
    setBedDraftError(undefined);
    setError('');
    setPage('inspect');
  }

  function backFromPhoneDraft() {
    if (action) request(() => setAction(undefined));
    else if (correctionRef.current)
      leaveCorrection(() => {
        clearCorrection();
        returnToPhoneRecap();
      });
    else guarded(async () => returnToPhoneRecap());
  }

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

  function changePage(next: GardenWorkspacePage, bed?: BedFocus) {
    const navigate = () => {
      if (next === 'drafts') {
        const current = editor.current?.getCurrent() ?? draftRef.current?.document;
        if (bed && current?.beds.some((value) => value.id === bed.id)) {
          const enterDraftBed = () => {
            setGardenView('layout');
            setBedToOpen({ id: bed.id });
            setChooserOpen(false);
            setPage('drafts');
          };
          const editingBedId = editor.current?.getEditingBedId?.();
          if (editingBedId && editingBedId !== bed.id) guarded(async () => enterDraftBed());
          else enterDraftBed();
        } else openDrafts(bed?.id);
      } else {
        draftPickerBed.current = undefined;
        setPhoneBedEdit(undefined);
        setBedDraftError(undefined);
        setRequestedPlan(undefined);
        setChooserOpen(false);
        setInspectionBed(bed);
        setPage(next);
        if (bed) {
          setGardenView('layout');
          const today = dayKey();
          setInspection({ kind: 'empty', date: today });
          showDate(today);
        }
      }
    };
    if (next !== 'drafts' && correctionRef.current) {
      leaveCorrection(() => {
        clearCorrection();
        navigate();
      });
    } else if (action)
      request(() => {
        setAction(undefined);
        navigate();
      });
    else navigate();
  }

  function changeGardenView(next: GardenWorkspaceView) {
    if (next === gardenView) return;
    request(() => {
      setGardenView(next);
      setActivityReturn(undefined);
      if (next === 'seedbed') setInspectionBed(undefined);
      if (page === 'inspect' && next === 'layout' && viewForInspection(inspection) === 'seedbed')
        showDate(inspection.date);
    });
  }

  async function initialDocument(): Promise<GardenDocument> {
    const current = latestRecorded(events);
    return current
      ? (await loadGardenEvent(metadata.id, current.id)).document
      : { name: metadata.name, dimensions: metadata.dimensions, beds: [] };
  }

  function beginCopy(selection?: GardenInspection, { duplicate = false }: { duplicate?: boolean } = {}) {
    guarded(async () => {
      const document = selection
        ? inspectionDocument(selection)
        : duplicate
          ? editor.current?.getCurrent()
          : await initialDocument();
      if (!document) throw new Error(t('workspace.noState'));
      if (
        phoneBedEdit &&
        draftPickerBed.current === phoneBedEdit.id &&
        !document.beds.some((bed) => bed.id === phoneBedEdit.id)
      ) {
        setBedDraftError(t('phone.recordedMissingBed', { name: phoneBedEdit.name }));
        return;
      }
      setBedDraftError(undefined);
      setPage('drafts');
      if (!duplicate) setChooserOpen(true);
      setAction({
        kind: 'copy',
        surface: duplicate ? undefined : 'picker',
        garden: { ...metadata, ...documentOf(document) },
        title: duplicate ? (draftRef.current?.title ?? metadata.name) : metadata.name,
        date: selection?.date ?? dayKey(),
      });
    });
  }

  function beginDraft(
    kind: TimelineAction,
    date = dayKey(),
    bedId?: string,
    title?: string,
    surface?: Action['surface'],
    manualDate?: string,
    activityFocus?: string,
  ) {
    guarded(async () => {
      const current = editor.current?.getCurrent();
      const selected = draftRef.current;
      if (!current || !selected) return;
      setAction({
        kind,
        garden: { ...current, location: metadata.location },
        title: title ?? selected.title,
        date,
        bedId,
        surface,
        manualTitle: title,
        manualDate,
        activityFocus,
      });
    });
  }

  function startCorrection(selection: GardenInspection) {
    if (selection.kind !== 'recorded') return;
    guarded(async () => {
      const { event } = selection;
      correctionDirty.current = false;
      correctionValid.current = true;
      setInspection(selection);
      setActivityReturn(undefined);
      setCorrection({ key: `${event.id}:${event.eventVersion}:${crypto.randomUUID()}`, event });
      setPage('drafts');
    });
  }

  function handleSelection(
    kind: SelectionAction,
    selection: GardenInspection,
    surface?: Action['surface'],
    garden = metadata,
  ) {
    if (surface === 'full' && (kind === 'copy' || kind === 'startCorrection')) closeFullCalendar();
    if (kind === 'copy') {
      beginCopy(selection);
      return;
    }
    if (kind === 'startCorrection') {
      startCorrection(selection);
      return;
    }
    const task = selection.kind === 'planned' ? selection.task : undefined;
    const record = selection.kind === 'recorded' ? selection.event : undefined;
    const document = inspectionDocument(selection) ?? { name: garden.name, dimensions: garden.dimensions, beds: [] };
    setAction({
      kind,
      garden: { ...garden, ...document },
      title: record?.title ?? task?.title ?? garden.name,
      date: kind === 'done' ? dayKey() : (record?.date ?? task?.plannedDate ?? selection.date),
      notes: record?.notes ?? task?.notes,
      record,
      task,
      surface,
    });
  }

  function reviewCorrection() {
    request(
      () =>
        void run(async () => {
          const problem = await corrector.current?.beforeLeaving();
          if (problem) throw new Error(problem);
          const event = correctionRef.current?.event;
          const current = corrector.current?.getCurrent();
          if (event && current)
            setAction({ kind: 'correct', garden: current, date: event.date, title: event.title, notes: event.notes });
        }),
    );
  }

  function showResult(selection: GardenInspection, surface?: Action['surface']) {
    if (surface === 'phone') return;
    if (surface === 'full') {
      setFullSelection((current) => current && { ...current, value: selection });
    } else {
      generation.current++;
      setReading(false);
      setInspection(selection);
      setActivityReturn(undefined);
      setInspectionBed(areaActivityBed(selection));
      setGardenView(viewForInspection(selection));
      setPage('inspect');
    }
  }

  async function submit(
    details: TaskDetails,
    event: GardenEventDetails,
    target?: PlannedTask,
    actual?: readonly SeedbedActual[],
    actualProductAmount?: number,
  ) {
    if (!action) return;
    const current = action.garden;
    const selected = draftRef.current;
    const source = selected && {
      draftId: selected.id,
      version: current.version,
      title: selected.title,
      garden: current,
    };
    const requestKey = JSON.stringify([
      action,
      details,
      event,
      target?.id,
      target?.version,
      actual,
      actualProductAmount,
    ]);
    let created: GardenDraft | undefined;
    switch (action.kind) {
      case 'copy': {
        const value = await saveDraft(
          metadata.id,
          token(`draft:${requestKey}`),
          undefined,
          details.title,
          documentOf(current),
          token(requestKey),
        );
        adoptDraft(value, draftPickerBed.current);
        draftPickerBed.current = undefined;
        created = value;
        setChooserOpen(false);
        setPage('drafts');
        break;
      }
      case 'rename': {
        if (!selected) break;
        const value = await saveDraft(
          metadata.id,
          selected.id,
          current.version,
          details.title,
          documentOf(current),
          token(requestKey),
        );
        draftRef.current = value;
        setDraft((previous) => previous && { ...previous, title: value.title });
        setDrafts((previous) =>
          previous.map((item) => (item.id === value.id ? { ...value, creatorLabel: item.creatorLabel } : item)),
        );
        editor.current?.adopt?.({ ...current, version: value.version });
        break;
      }
      case 'done': {
        if (action.task) {
          const completed = await completePlan(action.task, event, token(requestKey), actual, actualProductAmount);
          setTasks((previous) => previous.map((item) => (item.id === completed.id ? completed : item)));
          if (isSeedbedOnlyActivity(completed.activityType)) {
            showResult(
              { kind: 'seedbed', date: completed.completedDate ?? event.date, task: completed },
              action.surface,
            );
          } else if (isWorkOnlyCompletion(completed)) {
            showResult({ kind: 'work', date: completed.completedDate ?? event.date, task: completed }, action.surface);
          } else
            try {
              const recorded = await loadGardenEvent(current.id, completed.completionEventId!);
              showResult({ kind: 'recorded', date: recorded.date, event: recorded, task: completed }, action.surface);
            } catch (problem) {
              fail(problem);
              showResult({ kind: 'planned', date: completed.plannedDate, task: completed }, action.surface);
            }
        } else if (source) {
          const recorded = await recordDraft(
            source,
            event,
            details.bedId,
            token(`event:${requestKey}`),
            token(requestKey),
          );
          if (!details.bedId) clearDraftPlan(props.user.id, source.garden.id, source.draftId);
          showResult({ kind: 'recorded', date: recorded.date, event: recorded }, action.surface);
        }
        break;
      }
      case 'correct': {
        const old = correctionRef.current?.event;
        if (!old) break;
        const recorded = await saveHistoricalEvent(
          metadata.id,
          {
            event: old,
            document: old.document,
            details: { date: old.date, title: old.title, notes: old.notes },
            kind: old.kind ?? 'layout',
            bedId: old.bedId,
          },
          documentOf(current),
          event,
          old.id,
          token(requestKey),
        );
        clearCorrection();
        showResult({ kind: 'recorded', date: recorded.date, event: recorded });
        break;
      }
      case 'revise':
      case 'cancel': {
        if (!action.task) break;
        const value = await revisePlan(action.task, details, token(requestKey), action.kind === 'cancel');
        setTasks((previous) => previous.map((item) => (item.id === value.id ? value : item)));
        showResult({ kind: 'planned', date: value.plannedDate, task: value }, action.surface);
        break;
      }
      case 'deleteRecord': {
        if (!action.record) break;
        await deleteHistoryEntry(current.id, action.record.id, action.record.eventVersion ?? 1, token(requestKey));
        if (action.surface === 'full') setFullSelection(undefined);
        const remaining = events.filter((value) => value.id !== action.record!.id);
        setEvents(remaining);
        if (action.surface !== 'full') showDate(action.date, remaining);
        break;
      }
      case 'remove': {
        if (!selected) break;
        await removeDraft({ ...selected, version: current.version });
        clearDraftPlan(props.user.id, current.id, selected.id);
        draftRef.current = undefined;
        setDraft(undefined);
        setDrafts((previous) => previous.filter((value) => value.id !== selected.id));
        break;
      }
    }
    for (const prefix of ['', 'draft:', 'event:']) tokens.current.delete(prefix + requestKey);
    if (action.surface === 'full') setFullRevision((value) => value + 1);
    setAction(undefined);
    if (created) reviewRequestedPlan(created);
    void refresh({ updateInspection: false });
  }

  const saveSeedbedAdjustment: SaveSeedbedAdjustment = async (requestId, details) => {
    const completed = await recordSeedbedAdjustment(metadata.id, requestId, details);
    setTasks((previous) => [...previous.filter((item) => item.id !== completed.id), completed]);
    showResult({ kind: 'seedbed', date: details.date, task: completed });
    void refresh({ updateInspection: false });
  };

  async function savePlantOutcome(layout: GardenEventSnapshot, bedId: string, outcome: PlantOutcomeInput) {
    if (busyRef.current) throw storageError('timeline.conflict', { conflict: true });
    const title = t(
      outcome.kind === 'dead'
        ? 'plants.deathRecord'
        : outcome.kind === 'picked'
          ? 'plants.picked'
          : 'plants.harvestRecord',
    );
    const selection = {
      ...outcome,
      notes: outcome.notes.trim(),
      groups: outcome.groups
        .map((group) => ({
          ...group,
          positions: [...group.positions].sort(),
        }))
        .sort((a, b) => a.cropKey.localeCompare(b.cropKey)),
    };
    const key = JSON.stringify(['plant-outcome', layout.id, layout.eventVersion, bedId, title, selection]);
    const inspected = generation.current;
    let failure: unknown;
    await run(async () => {
      try {
        const event = await recordPlantOutcome(layout, bedId, selection, token(key), title);
        tokens.current.delete(key);
        if (!alive.current) return;
        const stillInspecting = inspected === generation.current;
        if (stillInspecting) {
          setInspection({ kind: 'recorded', date: event.date, event });
          setActivityReturn(undefined);
        }
        setEvents((previous) => [
          ...previous.filter((item) => item.id !== event.id),
          {
            ...event,
            deleted: false,
            bedName: event.document.beds.find((bed) => bed.id === bedId)?.name,
          },
        ]);
        void refresh({ updateInspection: stillInspecting, inspectCurrentLayout: true });
      } catch (problem) {
        failure = problem;
      }
    });
    if (failure) throw failure;
  }

  async function saveComposters(composters: readonly Composter[], change: ComposterChange): Promise<string | null> {
    const recorded = inspection.kind === 'recorded' ? inspection.event : undefined;
    const layout = recorded ? { id: recorded.id, version: recorded.eventVersion ?? 1 } : null;
    const date = inspection.date;
    const details = { date, ...describeComposterChange(change, t, locale) };
    const key = JSON.stringify(['composters', layout, details, composters]);
    const inspected = generation.current;
    let problem: string | null = t('history.conflict');
    await run(async () => {
      try {
        const event = await saveActualComposters(metadata.id, layout, token(key), details, composters);
        tokens.current.delete(key);
        if (!alive.current) return;
        if (inspected === generation.current) {
          showResult({ kind: 'recorded', date, event });
          if (phoneInspection?.composterId && !composters.some((bin) => bin.id === phoneInspection.composterId))
            setPhoneInspection(undefined);
        }
        setEvents((previous) => [...previous.filter((item) => item.id !== event.id), { ...event, deleted: false }]);
        void refresh({ updateInspection: false });
        problem = null;
      } catch (error) {
        problem = storageErrorText(timelineError(error), t);
        throw error;
      }
    });
    return problem;
  }

  const draftSave: GardenSession['save'] = async (current, document) => {
    const selected = draftRef.current;
    if (!selected) throw new Error(t('workspace.noDrafts'));
    const snapshot = documentOf(document);
    const key = JSON.stringify(['save', selected.id, current.version, snapshot]);
    const value = await saveDraft(metadata.id, selected.id, current.version, selected.title, snapshot, token(key));
    tokens.current.delete(key);
    draftRef.current = value;
    setDrafts((previous) =>
      previous.map((item) => (item.id === value.id ? { ...value, creatorLabel: item.creatorLabel } : item)),
    );
    return { ...current, ...value.document, version: value.version };
  };

  function draftSaved(current: SavedGarden) {
    if (draftRef.current)
      draftRef.current = { ...draftRef.current, document: documentOf(current), version: current.version };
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
    } else if (draftRef.current)
      await run(async () => {
        const value = await loadDraft(draftRef.current!.id);
        if (!value.closedAt) {
          adoptDraft(value);
          return;
        }
        draftRef.current = undefined;
        setDraft(undefined);
        setBedToOpen(undefined);
        setChooserOpen(true);
        setDrafts((previous) =>
          previous.map((item) => (item.id === value.id ? { ...value, creatorLabel: item.creatorLabel } : item)),
        );
        setError(t('workspace.draftReopenRequired'));
      });
  }

  function chooseGardens() {
    guarded(async () => {
      if (correctionRef.current)
        leaveCorrection(() => {
          clearCorrection();
          props.onChooseGardens();
        });
      else props.onChooseGardens();
    });
  }

  function timelineFeedback() {
    const message = error || (!editorActive && draftError);
    if (!message) return null;
    const viewingCurrentLayout =
      page === 'inspect' &&
      inspection.kind === 'recorded' &&
      inspection.event.id === currentEvent?.id &&
      inspection.date === dayKey();
    return (
      <div
        role="alert"
        className="flex shrink-0 items-center gap-2 bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
      >
        <span className="min-w-0 flex-1 break-words">{message}</span>
        <button
          type="button"
          className="min-h-11 shrink-0 cursor-pointer px-2 underline"
          disabled={refreshing}
          onClick={() => {
            setError('');
            void refresh({ inspectCurrentLayout: viewingCurrentLayout });
          }}
        >
          {t('timeline.refresh')}
        </button>
      </div>
    );
  }
  const planPrompt = requestedPlan && (
    <div className="flex shrink-0 items-center gap-2 bg-amber-50 px-3 text-sm dark:bg-amber-950">
      <p className="min-w-0 flex-1 break-words">{t('workspace.choosePlanDraft')}</p>
      <button
        type="button"
        className="min-h-11 cursor-pointer px-2 underline"
        onClick={() => setRequestedPlan(undefined)}
      >
        {t('timeline.cancel')}
      </button>
    </div>
  );

  function header(context: EditorHeaderContext = {}, { draftPicker = false }: { draftPicker?: boolean } = {}) {
    if (phone && phoneInspection && page === 'inspect') {
      const returnToRecap = !context.back || context.bedId === phoneInspection.bedId;
      return (
        <>
          <PageHeader
            title={context.title ?? (gardenView === 'seedbed' ? t('seedbed.title') : metadata.name)}
            subtitle={context.title ? metadata.name : undefined}
            back={{
              label: t(returnToRecap ? 'phone.backToRecap' : 'editor.backGarden'),
              disabled: busy || context.disabled,
              onClick: returnToRecap ? () => request(() => setPhoneInspection(undefined)) : context.back!,
            }}
            actions={
              <>
                <ThemeToggle />
                <WorkspaceNav
                  user={props.user}
                  phoneMenu
                  onChooseGardens={chooseGardens}
                  onOpenCalendar={openCalendarFromMenu}
                />
              </>
            }
          />
          {timelineFeedback()}
        </>
      );
    }
    const choosingDraft = page === 'drafts' && !correction && (chooserOpen || !draft);
    const showDraftControls = page === 'drafts' && !correction && !!draft && !draftPicker;
    function openDraftPicker() {
      draftPickerBed.current = context.bedId;
      setBedDraftError(undefined);
      setChooserOpen(true);
    }
    const activeGardenDraft = page === 'drafts' && !correction && !choosingDraft && !context.back ? draft : undefined;
    const subtitle = activeGardenDraft
      ? t('workspace.draftHeader', {
          name: activeGardenDraft.title,
          date: formatDraftDate(activeGardenDraft.createdAt, locale),
        })
      : correction
        ? t('workspace.correcting', { date: correction.event.date })
        : page === 'drafts'
          ? choosingDraft
            ? phoneBedEdit?.name
            : draft && context.title
              ? `${metadata.name} · ${draft.title}`
              : metadata.name
          : inspection.kind === 'planned'
            ? `${t('timeline.planned', { date: inspection.date })} · ${inspection.task.title}`
            : t(inspection.date === dayKey() ? 'workspace.current' : 'workspace.past', { date: inspection.date });
    const title =
      context.title ??
      correction?.event.title ??
      (page === 'drafts' && !choosingDraft ? draft?.title : undefined) ??
      metadata.name;
    const subtitleParts = correction ? [subtitle, context.subtitle] : [context.subtitle, subtitle];
    const back = context.back;
    const noteScope: NoteTarget | undefined =
      gardenView === 'seedbed' ? { kind: 'seedbed' } : context.bedId ? context.noteTarget : undefined;
    const noteTarget = context.noteTarget ?? noteScope;
    return (
      <>
        <WorkspaceHeader
          phone={phone}
          draftPicker={draftPicker}
          correction={!!correction}
          bed={!!context.back}
          title={title}
          subtitle={subtitleParts.filter(Boolean).join(' · ') || undefined}
          status={context.status}
          focusKey={context.focusKey}
          backLabel={
            context.backLabel ??
            (phone && page === 'drafts'
              ? t(action ? 'workspace.backDraft' : phoneBedEdit ? 'phone.backToBedRecap' : 'phone.backToRecap')
              : undefined)
          }
          page={page}
          onPage={(next) => {
            if (next !== page)
              changePage(next, context.bedId && context.title ? { id: context.bedId, name: context.title } : undefined);
          }}
          view={gardenView}
          onView={changeGardenView}
          viewBusy={page === 'inspect' && reading}
          onName={page === 'inspect' ? chooseGardens : undefined}
          onBack={
            back
              ? () => {
                  if (page === 'inspect') back();
                  else request(back);
                }
              : phone && page === 'drafts'
                ? backFromPhoneDraft
                : chooseGardens
          }
          onPlan={page === 'drafts' && !correction ? () => beginDraft('plan', dayKey(), context.bedId) : undefined}
          planDisabled={!draft || !!chooserOpen || !!action}
          onDraftActions={showDraftControls ? () => setDraftActionsOpen(true) : undefined}
          onChooseDraft={showDraftControls ? openDraftPicker : undefined}
          onNotes={correction ? undefined : () => openNotes({ target: noteScope, defaultTarget: noteTarget })}
          notesDisabled={!workLoaded || workError || reading || !!action}
          actions={context.actions}
          busy={busy || context.disabled}
          user={props.user}
          onChooseGardens={chooseGardens}
          onOpenCalendar={openCalendarFromMenu}
        />
        {phone && timelineFeedback()}
        {phone && page === 'drafts' && planPrompt}
      </>
    );
  }

  function closeInspectionCalendar() {
    if (action?.surface === 'inspection')
      request(() => {
        setAction(undefined);
        setInspectionCalendar(false);
      });
    else setInspectionCalendar(false);
  }

  function toggleInspectionCalendar() {
    if (inspectionCalendar || action?.surface === 'inspection') closeInspectionCalendar();
    else setInspectionCalendar(true);
  }

  const entries = useMemo(() => combineWork(tasks, events, today), [tasks, events, today]);
  const targets = useMemo(
    () =>
      noteTargets(
        actualGarden,
        (area) => (area.kind === 'unplanted' && area.name ? area.name : display.area(area, t)),
        { events: seedbedEvents ?? [], today, plantName: display.plant },
      ),
    [actualGarden, seedbedEvents, today, display, t],
  );
  const currentRecap =
    actualRecord &&
    currentEvent &&
    actualRecord.id === currentEvent.id &&
    actualRecord.eventVersion === currentEvent.eventVersion;
  const statistics = useMemo(
    () => lifecycleStatistics(today, events, seedbedEvents ?? [], tasks),
    [today, events, seedbedEvents, tasks],
  );
  const inspectedStatistics = useMemo(
    () =>
      inspection.date === today ? statistics : lifecycleStatistics(inspection.date, events, seedbedEvents ?? [], tasks),
    [today, inspection.date, events, seedbedEvents, tasks, statistics],
  );
  const currentInspection =
    inspection.kind === 'recorded' && inspection.event.eventVersion === currentEvent?.eventVersion
      ? inspection.event
      : undefined;
  function recapStatistics(value: typeof statistics) {
    return workLoaded
      ? (bedId?: string, areaId?: string) => (
          <PlantStatistics
            statistics={bedId ? value.forScope(bedId, areaId) : value}
            scoped={!!bedId}
            incomplete={seedbedError || workError}
          />
        )
      : undefined;
  }

  const locationsUnavailable =
    !workLoaded || workError || actualReadError || seedbedError || (!!currentEvent && !currentRecap);
  const standalonePlanner = action?.kind === 'plan' && !!draft && (action.surface !== 'full' || fullOpen);
  const plannerHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (standalonePlanner) plannerHeading.current?.focus({ preventScroll: true });
  }, [standalonePlanner]);
  const phoneVisible = phone && !phoneInspection && page === 'inspect' && !notes && !fullOpen && !standalonePlanner;
  const inspectionVisible = page === 'inspect' && !phoneVisible && !notes && !fullOpen && !standalonePlanner;
  const draftVisible = page === 'drafts' && !notes && !fullOpen && !standalonePlanner;
  function runDraftDialogAction(operation: () => void) {
    setDraftActionsOpen(false);
    operation();
  }
  const form =
    action?.kind === 'plan'
      ? draft && (
          <DraftActivityPlanner
            key={`${draft.id}:${action.garden.version}`}
            source={{ draftId: draft.id, version: action.garden.version, title: draft.title, garden: action.garden }}
            userId={props.user.id}
            activityFocus={action.activityFocus}
            seedbedEvents={seedbedEvents}
            bedId={action.bedId}
            manualTitle={action.manualTitle}
            manualDate={action.manualDate}
            showHeading={!standalonePlanner}
            onClose={() => setAction(undefined)}
            onDraftChanged={(value) => adoptDraft(value, action.bedId ?? bedToOpen?.id)}
            onUnplanned={(id) => {
              setTasks((previous) => previous.filter((task) => task.id !== id));
              if (action.surface === 'full') setFullRevision((revision) => revision + 1);
            }}
            onSaved={(scheduled, close) => {
              const ids = new Set(scheduled.map((value) => value.id));
              setTasks((previous) => [...previous.filter((value) => !ids.has(value.id)), ...scheduled]);
              if (action.surface === 'full') setFullRevision((value) => value + 1);
              if (close) setAction(undefined);
              void refresh({ updateInspection: false });
            }}
          />
        )
      : action && (
          <TimelineDialog
            key={JSON.stringify([
              action.kind,
              action.garden.id,
              action.date,
              action.garden.version,
              action.task?.id,
              action.record?.id,
            ])}
            action={action.kind}
            garden={action.garden}
            title={action.title}
            date={action.date}
            notes={action.notes}
            bedId={action.bedId}
            task={action.task}
            inline={!!action.surface && ['copy', 'rename', 'revise'].includes(action.kind)}
            onClose={() => setAction(undefined)}
            onSubmit={submit}
          />
        );
  const inline = action?.surface && ['copy', 'rename', 'revise'].includes(action.kind) ? action.surface : undefined;

  const settings: GardenSettingsOptions = {
    garden: metadata,
    userId: props.user.id,
    onSaved: (value) => {
      setMetadata(value);
      props.onSaved(value);
    },
    onDelete: props.onDeleteGarden
      ? async (value) => {
          if (correctionRef.current && (correctionDirty.current || !correctionValid.current))
            throw new Error(t('timeline.discardHelp'));
          await flushDraft();
          await props.onDeleteGarden!(value);
        }
      : undefined,
    onReload: async () => {
      if (correctionRef.current && (correctionDirty.current || !correctionValid.current))
        throw new Error(t('timeline.discardHelp'));
      await flushDraft();
      await props.onReload();
    },
  };
  const editorSession: GardenSession = {
    renderHeader: header,
    settings,
    bridge: editor,
    draftHistory: {
      loadLayouts: requestHistory,
      render: (scope, onClose, onSelectArea) => (
        <DraftHistoryPanel
          onSelectArea={onSelectArea}
          scope={scope}
          layouts={draftHistory}
          today={today}
          onClose={onClose}
          entries={workLoaded ? entries : undefined}
          workError={workError}
          seedbedEvents={seedbedEvents}
          seedbedError={seedbedError}
          refreshing={refreshing}
          onRefresh={() => void refresh({ updateInspection: false })}
        />
      ),
    },
    onValidityChange: () => {},
    busy,
    historyRevision,
    save: draftSave,
    isolated: true,
    onSaveError,
    bedToOpen,
    phoneBedOrigin: phoneBedEdit?.id,
    onReturnToBedRecap: returnToPhoneRecap,
    advice: draft && {
      draftId: draft.id,
      title: draft.title,
      seedbedEvents,
      reviewRevision: JSON.stringify(
        tasks.filter((task) => task.sourceDraftId === draft.id).map((task) => [task.id, task.status, task.version]),
      ),
      onPlanActivity: (key) => beginDraft('plan', dayKey(), undefined, undefined, undefined, undefined, key),
    },
  };
  const correctionSession: GardenSession = {
    renderHeader: header,
    busy,
    correctingRecordedLayout: true,
    primaryAction: (
      <Button disabled={busy || !!action} onClick={reviewCorrection}>
        {t('timeline.saveCorrection')}
      </Button>
    ),
    secondaryAction: (
      <Button
        variant="secondary"
        disabled={busy}
        onClick={() =>
          leaveCorrection(() => {
            clearCorrection();
            setPage('inspect');
          })
        }
      >
        {t('workspace.cancelCorrection')}
      </Button>
    ),
    onReloadVersion: () => void reloadDraft(),
    bridge: corrector,
    onValidityChange: (valid) => {
      correctionValid.current = valid;
    },
    save: async (current, document) => ({ ...current, ...document, version: current.version + 1 }),
    isolated: true,
    bedId: correction?.event.bedId,
    hasLocalChanges: () => correctionDirty.current,
  };
  const editorActive =
    props.active !== false &&
    !notes &&
    !fullOpen &&
    !busy &&
    page === 'drafts' &&
    !correction &&
    !action &&
    !discard &&
    !chooserOpen;
  const editorHidden = !!notes || fullOpen || !!action || !!discard || !!chooserOpen;
  const fullOverlay = (fullSelection || inline === 'full') && (
    <EditorScreen
      toolbar={null}
      header={
        <PageHeader
          title={t('timeline.calendar')}
          subtitle={fullSelection?.garden.name ?? metadata.name}
          back={{
            label: t('workspace.backWork'),
            onClick: () => {
              if (inline === 'full') request(() => setAction(undefined));
              else setFullSelection(undefined);
            },
          }}
          actions={
            <>
              <ThemeToggle />
              <WorkspaceNav user={props.user} />
            </>
          }
        />
      }
    >
      {phone ? (
        <div data-page-scroll className="phone-page-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="phone-content space-y-6">
            {inline === 'full'
              ? form
              : fullSelection && (
                  <>
                    <PhoneActivityDetail
                      entry={fullSelection.entry}
                      loaded={fullSelection.value}
                      recordPending={busy || !!action}
                      seedbedEvents={fullSelection.garden.id === metadata.id ? seedbedEvents : undefined}
                      onRecord={(value) => handleSelection('done', value, 'full', fullSelection.garden)}
                    />
                    {(fullSelection.value.kind === 'recorded' || fullSelection.value.kind === 'planned') && (
                      <details className={outlinedCard}>
                        <summary className="min-h-11 cursor-pointer content-center font-semibold">
                          {t('workspace.versionActions')}
                        </summary>
                        <TimelineSelectionActions
                          compact
                          inspection={fullSelection.value}
                          busy={busy}
                          summary="none"
                          manageLayout={fullSelection.garden.id === metadata.id}
                          onAction={(kind, value) => handleSelection(kind, value, 'full', fullSelection.garden)}
                        />
                      </details>
                    )}
                  </>
                )}
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          {fullSelection && (
            <TimelinePreview
              inspection={fullSelection.value}
              seedbedEvents={fullSelection.garden.id === metadata.id ? seedbedEvents : undefined}
            />
          )}
          <div
            className={
              fullSelection
                ? 'max-h-[55%] min-h-0 shrink-0 overflow-y-auto border-t border-stone-200 p-4 lg:max-h-none lg:w-80 lg:border-t-0 lg:border-l xl:w-96 dark:border-stone-800'
                : 'min-h-0 flex-1 overflow-y-auto p-4'
            }
          >
            <div className="mx-auto max-w-xl">
              {inline === 'full'
                ? form
                : fullSelection && (
                    <TimelineSelectionActions
                      inspection={fullSelection.value}
                      busy={busy}
                      manageLayout={fullSelection.garden.id === metadata.id}
                      onAction={(kind, value) => handleSelection(kind, value, 'full', fullSelection.garden)}
                    />
                  )}
            </div>
          </div>
        </div>
      )}
    </EditorScreen>
  );

  function openPhoneMap(view: GardenWorkspaceView, bedId?: string) {
    setInspectionBed(actualGarden.beds.find((bed) => bed.id === bedId));
    setInspectionCalendar(false);
    setGardenView(view);
    setPhoneInspection({ bedId });
    showDate(today);
  }

  function openPhoneComposter(id: string) {
    if (!actualRecord?.document.composters?.some((bin) => bin.id === id)) return;
    ++generation.current;
    setReading(false);
    setError('');
    setActivityReturn(undefined);
    setInspectionBed(undefined);
    setInspectionCalendar(false);
    setGardenView('layout');
    setInspection({ kind: 'recorded', date: today, event: actualRecord });
    setPhoneInspection({ composterId: id });
  }

  return (
    <div
      style={{ height: viewport.heightPx, ...(phone ? { position: 'relative', top: viewport.topPx } : {}) }}
      className="flex min-h-0 flex-col overflow-hidden bg-stone-50 text-stone-900 [--editor-top:0px] dark:bg-stone-950 dark:text-stone-100"
    >
      {!phone && timelineFeedback()}
      {(phone || phoneVisited) && (
        <PhoneGardenWorkspace
          visible={phoneVisible}
          active={props.active !== false}
          user={props.user}
          garden={actualGarden}
          gardenName={metadata.name}
          recordedDate={currentRecap || workError ? actualRecord?.date : undefined}
          recapLoading={!workLoaded || (!!currentEvent && !currentRecap && !actualReadError && !workError)}
          recapError={actualReadError}
          workLoaded={workLoaded}
          workError={workError}
          entries={entries}
          seedbedEvents={seedbedEvents}
          targets={targets}
          plantStatistics={recapStatistics(statistics)}
          externalNoteRevision={externalNoteRevision}
          locationsUnavailable={locationsUnavailable}
          today={today}
          refreshing={refreshing}
          recordPending={action?.surface === 'phone'}
          settings={settings}
          onChooseGarden={chooseGardens}
          onDrafts={() => openDrafts()}
          onEditBed={editPhoneBed}
          onCalendar={openCalendarFromMenu}
          onRefresh={refreshPhone}
          onMap={openPhoneMap}
          onComposter={openPhoneComposter}
          loadActivity={readPhoneActivity}
          onRecord={(value) => handleSelection('done', value, 'phone')}
        />
      )}
      {(!phone || phoneInspection) && (
        <FieldScope prefix={inspectionVisible ? '' : 'hidden-inspection-'}>
          <div hidden={!inspectionVisible} inert={!inspectionVisible} className="min-h-0 flex-1">
            <GardenInspectionPage
              renderHeader={header}
              inspection={inspection}
              view={gardenView}
              busy={busy || reading}
              loading={!workLoaded || reading}
              phone={phone && !!phoneInspection}
              visible={inspectionVisible}
              directComposterId={phone ? phoneInspection?.composterId : undefined}
              onCloseDirectComposter={() => setPhoneInspection(undefined)}
              bedFocus={inspectionBed}
              onBedFocus={setInspectionBed}
              onDrafts={() => openDrafts()}
              settings={settings}
              seedbedEvents={seedbedEvents}
              seedbedError={seedbedError}
              onRefreshSeedbed={() => void refresh({ updateInspection: false })}
              onSaveSeedbedAdjustment={saveSeedbedAdjustment}
              onNotes={
                !workError || (phone && phoneInspection)
                  ? (target, mode, origin) =>
                      openNotes(
                        {
                          target,
                          startInForm: mode === 'new',
                          backLabel:
                            phone && phoneInspection && gardenView === 'seedbed' ? t('phone.backToSeedbed') : undefined,
                        },
                        origin,
                      )
                  : undefined
              }
              onComposterNotes={(target, mode, origin) =>
                openNotes(
                  {
                    target,
                    startInForm: mode === 'create',
                    backLabel: t('phone.backToComposter'),
                  },
                  origin,
                )
              }
              currentLayoutId={currentEvent?.id}
              onRefreshComposters={() => refresh({ inspectCurrentLayout: true })}
              plantStatistics={recapStatistics(inspectedStatistics)}
              onPlantOutcome={
                workLoaded && !workError && currentInspection
                  ? (bedId, details) => savePlantOutcome(currentInspection, bedId, details)
                  : undefined
              }
              onReloadPlants={() => void refresh({ inspectCurrentLayout: true })}
              garden={metadata}
              onSaveComposters={workLoaded && !workError ? saveComposters : undefined}
              onAction={(kind, value) => {
                if (kind === 'revise') setInspectionCalendar(true);
                handleSelection(kind, value, 'inspection');
              }}
              onCalendar={toggleInspectionCalendar}
              onCloseCalendar={closeInspectionCalendar}
              calendarReviewing={inline === 'inspection'}
              calendar={
                inspectionCalendar &&
                (!phone || inspectionVisible) && (
                  <GardenCalendar
                    inspection={inspection}
                    bedId={inspectionBed?.id}
                    entries={entries}
                    events={events}
                    garden={metadata}
                    userId={props.user.id}
                    visible={inspectionVisible && props.active !== false && workLoaded && !workError}
                    busy={busy || reading}
                    reading={!workLoaded || reading}
                    refreshing={refreshing}
                    historyReady={workLoaded && !workError}
                    onDay={showDate}
                    onToday={() => returnToCalendarDay(dayKey())}
                    onRefresh={() => void refresh()}
                    onClose={closeInspectionCalendar}
                    onRecord={showCalendarRecord}
                    onBackToDay={activityReturn && (() => returnToCalendarDay(activityReturn.date))}
                    onEntry={(entry) =>
                      openActivity(
                        () => readEntry(entry),
                        entry.task?.activityType,
                        !entry.bedId || entry.bedId === inspectionBed?.id ? inspectionBed : undefined,
                        { fromCalendar: true },
                      )
                    }
                    onFullCalendar={openFullCalendar}
                    selectionActions={
                      <TimelineSelectionActions
                        inspection={inspection}
                        busy={busy || reading}
                        summary="none"
                        onAction={(kind, value) => handleSelection(kind, value, 'inspection')}
                      />
                    }
                    form={inline === 'inspection' ? form : undefined}
                  />
                )
              }
            />
          </div>
        </FieldScope>
      )}
      {notes && (
        <GardenNotes
          key={metadata.id}
          gardenId={metadata.id}
          gardenName={metadata.name}
          target={notes.target}
          defaultTarget={notes.defaultTarget}
          startInForm={notes.startInForm}
          backLabel={notes.backLabel}
          targets={targets}
          phone={phone}
          locationsUnavailable={phone && locationsUnavailable}
          onRetryLocations={refreshPhone}
          onChange={phone ? () => setExternalNoteRevision((value) => value + 1) : undefined}
          onClose={() => setNotes(undefined)}
          onChooseGardens={chooseGardens}
        />
      )}
      <FieldScope prefix={draftVisible ? '' : 'hidden-editor-'}>
        <div hidden={!draftVisible} inert={!draftVisible} className="flex min-h-0 flex-1 flex-col">
          {!phone && planPrompt}
          <div className="min-h-0 flex-1">
            <GardenDraftPage
              active={draftVisible && props.active !== false}
              chooserOpen={chooserOpen}
              userId={props.user.id}
              header={header({}, { draftPicker: true })}
              drafts={drafts}
              selectedId={draft?.id}
              correction={correction}
              busy={busy || !!action}
              loaded={loaded}
              listError={draftListError}
              onRetryList={() => void refreshDraftList()}
              form={inline === 'picker' ? form : undefined}
              closableDraftIds={closableDraftIds}
              onSetClosed={changeDraftClosed}
              onChoose={chooseDraft}
              onNew={() => beginCopy()}
              newLabel={phoneBedEdit && chooserOpen ? t('phone.draftFromRecorded') : undefined}
              selectionError={bedDraftError}
              editor={
                draft && (
                  <GardenPage
                    {...props}
                    key={`${draft.id}:${editorRevision}`}
                    garden={{ ...metadata, ...draft.document, version: draft.version }}
                    session={editorSession}
                    active={editorActive}
                    onSaved={draftSaved}
                    onChooseGardens={chooseGardens}
                    pickerOpen={props.pickerOpen || editorHidden}
                    onReload={reloadDraft}
                    onDiscardChanges={() => void reloadDraft()}
                  />
                )
              }
              correctionEditor={
                correction && (
                  <GardenPage
                    {...props}
                    key={correction.key}
                    garden={{ ...metadata, ...correction.event.document, version: 1 }}
                    session={correctionSession}
                    active={props.active !== false && page === 'drafts' && !editorHidden}
                    onSaved={correctionSaved}
                    onChooseGardens={chooseGardens}
                    pickerOpen={props.pickerOpen || editorHidden}
                    onReload={reloadDraft}
                    onDiscardChanges={() =>
                      leaveCorrection(() => {
                        clearCorrection();
                        setPage('inspect');
                      })
                    }
                  />
                )
              }
            />
          </div>
        </div>
      </FieldScope>
      {(fullOpen || fullVisit) && (
        <FieldScope prefix={fullOpen && !standalonePlanner ? '' : 'hidden-full-calendar-'}>
          <div
            data-workspace-screen="calendar"
            hidden={!fullOpen || standalonePlanner}
            inert={!fullOpen || standalonePlanner}
            className="min-h-0 flex-1 [--editor-height:100%]"
          >
            <CalendarPage
              user={props.user}
              garden={actualGarden}
              active={fullOpen && !standalonePlanner && props.active !== false}
              backLabel={props.fullCalendar?.backLabel ?? t('editor.backGarden')}
              onBack={closeFullCalendar}
              timeline={{
                revision: fullRevision,
                load: loadTimelineWork,
                initialDay: inspection.date,
                onEntry: openFullEntry,
                onPlan: planFromFull,
                overlay: fullOverlay,
              }}
            />
          </div>
        </FieldScope>
      )}
      {draftVisible && !correction && draft && draftActionsOpen && (
        <Sheet title={t('workspace.draftActions')} onClose={() => setDraftActionsOpen(false)}>
          <DraftActions
            stacked
            busy={busy}
            onDuplicate={() => runDraftDialogAction(() => beginCopy(undefined, { duplicate: true }))}
            onRename={() => runDraftDialogAction(() => beginDraft('rename'))}
            onRecord={() => runDraftDialogAction(() => beginDraft('done'))}
            onRemove={() => runDraftDialogAction(() => beginDraft('remove'))}
            onCloseDraft={
              closableDraftIds.has(draft.id)
                ? () => runDraftDialogAction(() => changeDraftClosed(draft, true))
                : undefined
            }
          />
        </Sheet>
      )}
      {standalonePlanner ? (
        <div
          data-workspace-screen="draft-planner"
          className="min-h-0 flex-1 [--editor-height:100%] lg:[&>main>[data-page-scroll]]:[container-type:size]"
        >
          <EditorScreen
            scroll
            toolbar={null}
            feedback={phone ? timelineFeedback() : undefined}
            header={
              <PageHeader
                title={t('timeline.plan')}
                headingRef={plannerHeading}
                subtitle={[draft.title, action.garden.beds.find((bed) => bed.id === action.bedId)?.name]
                  .filter(Boolean)
                  .join(' · ')}
                back={{
                  label: t(action.surface === 'full' ? 'workspace.backWork' : 'workspace.backDraft'),
                  onClick: () => request(() => setAction(undefined)),
                }}
                actions={
                  <>
                    <ThemeToggle />
                    <WorkspaceNav user={props.user} onOpenCalendar={openCalendarFromMenu} calendarDisabled={busy} />
                  </>
                }
              />
            }
          >
            <div
              className={
                phone ? 'phone-content' : 'px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-6'
              }
            >
              <div className={action.task ? 'mx-auto max-w-3xl' : 'mx-auto max-w-[88rem]'}>{form}</div>
            </div>
          </EditorScreen>
        </div>
      ) : (
        action && !inline && form
      )}
      {discard && (
        <Sheet title={t('timeline.discardTitle')} onClose={() => setDiscard(undefined)}>
          <div className="space-y-3">
            <p>{t('timeline.discardHelp')}</p>
            <Button
              variant="danger"
              onClick={() => {
                const next = discard.run;
                setDiscard(undefined);
                next();
              }}
            >
              {t('timeline.discard')}
            </Button>
            <Button variant="secondary" onClick={() => setDiscard(undefined)}>
              {t('timeline.stay')}
            </Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
