import { PageHeader } from '../../shared/ui/PageHeader';
import { CropColorContext, useGardenCropColors } from '../planting/CropColorContext';
import { EditHistoryActions } from '../../shared/ui/EditHistoryActions';
import { WorkspaceNav, useWorkspaceNavigation, useWorkspaceBeforeSignOut } from '../../shared/navigation/WorkspaceNavigation';
import { WorkspaceHelp, useWorkspaceHelp } from '../../shared/navigation/WorkspaceHelp';
import { useEditorShortcuts } from '../../shared/keyboard/useEditorShortcuts';
import { useAreaClipboard } from '../area-editor/useAreaClipboard';
import { GardenLocationForm } from '../gardens/GardenLocationForm';
import { saveGardenLocation } from '../gardens/gardenRepository';
import { Sheet } from '../../shared/ui/Sheet';
import { useI18n } from '../../shared/i18n/I18nProvider';
import type { HistoryEditorOptions } from '../history/historyDraft';
import { HistoryEditPage } from '../history/HistoryEditPage';
import { ThemeToggle } from '../appearance/ThemeToggle';
import { useCallback, useImperativeHandle, useState, useEffect } from 'react';
import type { User } from '@supabase/supabase-js';
import { useBedClipboard } from '../beds/useBedClipboard';
import { useBedDeletion } from '../beds/useBedDeletion';
import { GardenCanvas, gardenCanvasId } from './GardenCanvas';
import { ComposterForm } from '../composters/ComposterForm';
import { ComposterDetails } from '../composters/ComposterDetails';
import { ComposterFill } from '../composters/ComposterFill';
import { GardenPanels } from './GardenPanels';
import type { GardenPanel } from './GardenPanels';
import { GardenToolbar } from './GardenToolbar';
import { GardenBedTools } from './GardenBedTools';
import { useGardenLayout } from './useGardenLayout';
import type { GardenDocument, SavedGarden } from '../gardens/gardenDocument';
import { useGardenPersistence } from '../gardens/useGardenPersistence';
import { GardenSaveFeedback } from '../gardens/GardenSaveFeedback';
import { EditorScreen } from '../../shared/ui/EditorScreen';
import { usePhoneLayout } from '../../shared/hooks/usePhoneLayout';
import { BedPage } from '../bed-editor/BedPage';
import { GardenAdvice } from './GardenAdvice';
import type { CropIdeasSelection, GardenAdviceSession } from './GardenAdvice';
import { GardenSummaryPanel } from './GardenSummary';
import { GardenSettingsPanel } from '../garden-timeline/GardenSettingsPanel';
import { GardenSettingsAction } from './GardenSettingsAction';
import type { GardenSettingsOptions } from '../garden-timeline/GardenSettingsPanel';
import { EditorSidebar } from '../../shared/ui/EditorSidebar';
import { BedForm } from '../beds/BedForm';
import { useGardenHistory } from '../history/useGardenHistory';
import { GardenHistoryInspector } from '../history/GardenHistoryInspector';
import { GardenStorageError, storageErrorText } from '../gardens/gardenErrors';
import { CanvasNavigation } from '../plan-camera/CanvasNavigation';
import type { CameraCommand } from '../plan-camera/planCamera';

import type { ReactNode } from 'react';
import type { DraftHistoryScope } from '../garden-timeline/draftHistory';
import { DraftHistoryButton } from '../garden-timeline/DraftHistoryButton';
import type { EditorHeaderRenderer } from '../garden-timeline/WorkspaceHeader';
import type { GardenWorkspaceView } from '../garden-timeline/gardenTimeline';
import { SeedbedLinksContext } from '../seedbed/SeedbedAreaControls';
import { SeedbedPage } from '../seedbed/SeedbedPage';
import { setManualSowing, setSeedbedLink } from '../seedbed/seedbed';

export type GardenSession = HistoryEditorOptions & {
  correctingRecordedLayout?: boolean;
  save?: (current: SavedGarden, document: GardenDocument) => Promise<SavedGarden>;
  onSaveError?: (message: string | null) => void;
  renderHeader?: EditorHeaderRenderer;
  primaryAction?: ReactNode;
  secondaryAction?: ReactNode;
  onDraftActions?: () => void;
  settings?: GardenSettingsOptions;
  draftActionsLabel?: string;
  isolated?: boolean; hasLocalChanges?: () => boolean;
  draftHistory?: { loadLayouts: () => void; render: (scope: DraftHistoryScope, onClose: () => void, onSelectArea?: (id: string | null) => void) => ReactNode };
  busy?: boolean;
  historyRevision?: string;
  view?: GardenWorkspaceView;
  bedToOpen?: { id: string };
  phoneBedOrigin?: string;
  onReturnToBedRecap?: () => void;
  advice?: GardenAdviceSession;
};
type GardenPageProps = {
  session?: GardenSession; active?: boolean;
  renderHeader?: EditorHeaderRenderer;
  user: User; garden: SavedGarden; historyDraft?: HistoryEditorOptions; onSaved: (garden: SavedGarden) => void;
  onChooseGardens: () => void; pickerOpen: boolean; onReload: () => Promise<void>;
  onDiscardChanges: () => void;
  onEditorContextChange?: (context: 'garden' | 'bed' | 'area') => void;
  onOpenCalendar?: () => void;
  onDeleteGarden?: (current: SavedGarden) => Promise<void>;
};

export function GardenPage(props: GardenPageProps) {
  const help = useWorkspaceHelp();
  if (help) return <GardenEditor {...props} />;
  return <WorkspaceHelp><GardenEditor {...props} /></WorkspaceHelp>;
}

function GardenEditor({ user, garden, onSaved, onChooseGardens, pickerOpen, onReload, onDiscardChanges, historyDraft, onEditorContextChange, onOpenCalendar, onDeleteGarden, session, renderHeader = session?.renderHeader, active = true }: GardenPageProps) {
  const { t } = useI18n();
  const phone = usePhoneLayout();
  const navigation = useWorkspaceNavigation();
  const help = useWorkspaceHelp();
  const [locationOpen, setLocationOpen] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [locationSaving, setLocationSaving] = useState(false);
  const scopeBed = session?.bedId ?? historyDraft?.bedId;
  const persistence = useGardenPersistence(garden, onSaved, session?.save ?? (historyDraft ? async (current, document) => ({ ...current, ...document, version: current.version + 1 }) : undefined));

  useEffect(() => { session?.onSaveError?.(persistence.status.state === 'error' ? persistence.status.translationKey ? t(persistence.status.translationKey) : persistence.status.message : null); }, [persistence.status,session?.onSaveError,t]);
  const layout = useGardenLayout({ name: garden.name, dimensions: garden.dimensions, beds: garden.beds, seedbed: garden.seedbed, composters: garden.composters }, persistence.enqueue);
  const cropColors = useGardenCropColors(layout.beds);
  const history = useGardenHistory(garden.id, persistence.beforeLeaving, persistence.getCurrent);
  const bedToOpen = session?.bedToOpen;
  const initialBedId = scopeBed ?? bedToOpen?.id ?? null;
  const [selectedBedId, setSelectedBedId] = useState<string | null>(initialBedId);
  const [resizingBedId, setResizingBedId] = useState<string | null>(null);
  const [cameraCommand, setCameraCommand] = useState<CameraCommand>();
  const [panning, setPanning] = useState(false);
  function moveCamera(action: CameraCommand['action']) {
    setCameraCommand((previous) => ({ action, targetId: selectedBedId ?? undefined, revision: (previous?.revision ?? 0) + 1 }));
  }
  const [resizeError, setResizeError] = useState<string | null>(null);
  const [panel, setPanel] = useState<GardenPanel | null>(null);
  const [settingsPending, setSettingsPending] = useState(false);
  useEffect(() => { setResizeError(null); }, [resizingBedId, selectedBedId]);
  function selectBed(id: string | null) {
    if (id !== selectedBedId) setResizingBedId(null);
    if ((!id && panel === 'bed-recap') || (id && (panel === 'recap' || panel === 'add' || panel === 'add-composter'))
      || (id !== selectedBedId && panel === 'composter')) setPanel(null);
    setSelectedBedId(id);
  }
  function undo() { setResizingBedId(null); layout.undo(); selectBed(null); }
  function redo() { setResizingBedId(null); layout.redo(); selectBed(null); }
  const [leaving, setLeaving] = useState(false);
  const [bedAdvice, setBedAdvice] = useState<{ areaId?: string; date: string }>();
  const [adviceSelection, setAdviceSelection] = useState<CropIdeasSelection>();
  const [editingBedId, setEditingBedId] = useState<string | null>(initialBedId);
  const seedbedOpen = session?.view === 'seedbed';
  const [historyOpen, setHistoryOpen] = useState(false);
  const draftHistory = session?.draftHistory;
  const selectedBed = layout.beds.find(bed => bed.id === selectedBedId);
  const historyScope: DraftHistoryScope = seedbedOpen ? { kind: 'seedbed' } : selectedBed ? { kind: 'bed', bed: selectedBed } : { kind: 'garden' };
  const readOnly = !history.current || history.saving;
  function toggleHistory() {
    if (!historyOpen) {
      setPanel(null);
      setResizingBedId(null);
    }
    setHistoryOpen(!historyOpen);
  }
  const loadHistoryLayouts = draftHistory?.loadLayouts;
  useEffect(() => { if (historyOpen && !seedbedOpen) loadHistoryLayouts?.(); }, [historyOpen, seedbedOpen, loadHistoryLayouts]);
  const shown = history.current ? layout : history.selected?.document;
  const shownSelection = !scopeBed || scopeBed === selectedBedId ? shown?.beds.find(bed => bed.id === selectedBedId) : undefined;
  const selectedComposter = shown?.composters?.find(bin => bin.id === selectedBedId);
  const canEditComposters = !scopeBed && !readOnly && (!!session?.correctingRecordedLayout || !!historyDraft) && !persistence.status.conflict;
  const addComposterOpen = !seedbedOpen && panel === 'add-composter' && canEditComposters;
  function selectObject(id: string | null, activate: boolean) {
    selectBed(id);
    if (activate && id && shown?.composters?.some(bin => bin.id === id)) {
      setHistoryOpen(false);
      setPanel('composter');
    }
  }
  const bedActionsInSidebar = !!shownSelection && !readOnly && !scopeBed;
  const bedRecap = panel === 'bed-recap' ? shown?.beds.find(bed => bed.id === selectedBedId) : undefined;
  const summaryOpen = !!shown && (panel === 'recap' || !!bedRecap);
  const settingsOpen = panel === 'settings';
  const advice = session?.advice;
  const adviceOpen = !seedbedOpen && !!advice && !readOnly && panel === 'advice';
  const addOpen = !seedbedOpen && panel === 'add' && !readOnly;
  const editingBed = !history.current || history.saving ? undefined : layout.beds.find((bed) => bed.id === editingBedId);
  const [bedDraftValid, setBedDraftValid] = useState(true);
  const onBedValidityChange = useCallback((valid: boolean) => { setBedDraftValid(valid); historyDraft?.onValidityChange(valid); session?.onValidityChange(valid); }, [historyDraft?.onValidityChange, session?.onValidityChange]);
  useImperativeHandle(session?.bridge ?? historyDraft?.bridge, () => ({
    beforeLeaving: async () => !bedDraftValid ? t('editor.finishAreaSignout') : persistence.beforeLeaving(),
    getCurrent: persistence.getCurrent,
    getEditingBedId: () => editingBedId,
    adopt: persistence.adopt,
  }));
  async function beforeSignOut() {
    if (session?.hasLocalChanges?.()) return t('timeline.discardHelp');
    if (historyDraft) return t('editor.historySignout');
    if (editingBed && !bedDraftValid) return t('editor.finishAreaSignout');
    return persistence.beforeLeaving();
  }
  useWorkspaceBeforeSignOut(beforeSignOut);

  useEffect(() => { if (!active || readOnly || (navigation && navigation.destination !== 'gardens')) setResizingBedId(null); }, [active, readOnly, navigation?.destination]);
  useEffect(() => { if (active && !editingBed) onEditorContextChange?.('garden'); }, [active, editingBed, onEditorContextChange]);
  useEffect(() => {
    if (seedbedOpen) { setPanel(null); setResizingBedId(null); }
  }, [seedbedOpen]);

  function removeBed(id: string) {
    if (readOnly || scopeBed) return;
    setResizingBedId(null);
    layout.deleteBed(id);
    setSelectedBedId(null);
    setPanel(null);
    setEditingBedId(null);
  }
  const shortcutsEnabled = active && !help?.open && !readOnly && !editingBed && !seedbedOpen && !history.editingHistory && !leaving && !locationOpen
    && !persistence.status.conflict && (panel === null || summaryOpen) && !pickerOpen;
  useBedDeletion(selectedBed?.id ?? null, removeBed, shortcutsEnabled && !scopeBed);
  const clipboard = useBedClipboard({
    selectedBed: editingBed ?? layout.beds.find((bed) => bed.id === selectedBedId),
    onPaste: (copy) => readOnly ? null : layout.pasteBed(copy), onSelect: selectBed,
    enabled: shortcutsEnabled && !scopeBed,
  });
  const areaClipboard = useAreaClipboard();
  useEditorShortcuts({ enabled: shortcutsEnabled,
    onUndo: layout.canUndo ? undo : undefined,
    onRedo: layout.canRedo ? redo : undefined,
  });

  function showBed(id: string, advice?: { areaId?: string; date: string }) {
    setBedAdvice(advice);
    setResizingBedId(null); setSelectedBedId(id); setPanel(null); setEditingBedId(id);
  }

  function editBed(id: string) {
    if (readOnly || (scopeBed && scopeBed !== id)) return;
    showBed(id);
  }

  useEffect(() => {
    if (!bedToOpen || scopeBed) return;
    if (bedToOpen.id !== editingBedId && layout.beds.some(bed => bed.id === bedToOpen.id)) showBed(bedToOpen.id);
  }, [bedToOpen]);

  function openPanel(next: GardenPanel) {
    setHistoryOpen(false);
    setResizingBedId(null);
    if (next === 'advice') setAdviceSelection(undefined);
    if (next === 'add' || next === 'add-composter') { setSelectedBedId(null); setPanning(false); }
    setPanel(current => current === next ? null : next);
  }

  function toggleBedResize() {
    setHistoryOpen(false);
    setPanel(null);
    setPanning(false);
    setResizingBedId(resizingBedId === selectedBedId ? null : selectedBedId);
  }

  const onGardenSettings = session?.settings || (session?.hasLocalChanges && !scopeBed) ? () => openPanel('settings') : undefined;

  async function chooseGardens() {
    if (leaving) return;
    setLeaving(true);
    const error = await persistence.beforeLeaving();
    if (!error) { setPanel(null); onChooseGardens(); }
    setLeaving(false);
  }
  async function openCalendar() {
    if (leaving || !onOpenCalendar) return;
    setLeaving(true); setPanel(null);
    try { if (!await persistence.beforeLeaving()) onOpenCalendar(); }
    finally { setLeaving(false); }
  }
  async function deleteCurrentGarden() {
    const error = await persistence.beforeLeaving();
    if (error) throw new GardenStorageError(error, persistence.status.conflict);
    await onDeleteGarden?.(persistence.getCurrent());
  }
  const feedback = <GardenSaveFeedback status={persistence.status} onRetry={persistence.beforeLeaving} onReload={onReload} onDiscardChanges={onDiscardChanges} />;
  if (history.editingHistory) return <CropColorContext value={cropColors}><HistoryEditPage key={`${history.editingHistory.event?.id ?? 'new'}:${history.editingHistory.event?.eventVersion ?? 0}`} onReload={history.reloadHistoryEdit} draft={history.editingHistory} current={persistence.getCurrent()} user={user} onBack={history.closeHistoryEdit} onSaved={history.historyEdited} /></CropColorContext>;
  const adviceSource = advice && active && persistence.status.state === 'saved' ? {
    draftId: advice.draftId, title: advice.title, version: persistence.getCurrent().version,
    garden: { ...persistence.getCurrent(), location: garden.location },
  } : undefined;
  if (editingBed) return <CropColorContext value={cropColors}><SeedbedLinksContext value={session?.view ? {
    links: layout.seedbed?.links ?? [],
    disabled: !!persistence.status.conflict || !!session.busy,
    onChange: (link, enabled) => layout.updateSeedbed(current => setSeedbedLink(current, link, enabled)),
  } : null}><BedPage key={editingBed.id} bed={editingBed} user={user} userId={user.id} status={persistence.status} feedback={feedback}
    initialAdvice={bedAdvice} renderHeader={renderHeader} workflowActions={session?.secondaryAction ? <>{session.primaryAction}{session.secondaryAction}</> : undefined} active={active}
    planning={advice && { session: advice, source: adviceSource, saving: !active || persistence.status.state === 'saving' }}
    returnToBedRecap={session?.phoneBedOrigin === editingBed.id}
    draftHistory={draftHistory && { open: historyOpen, render: (scope, onSelectArea) => draftHistory.render(scope, () => setHistoryOpen(false), onSelectArea),
      onToggle: toggleHistory, onClose: () => setHistoryOpen(false) }} isolated={!!session} workflowBusy={session?.busy} historyRevision={session?.historyRevision} onEditorContextChange={onEditorContextChange} historyDraft={!!historyDraft || !!session?.hasLocalChanges} onValidityChange={onBedValidityChange}
    onOpenCalendar={onOpenCalendar ? () => void openCalendar() : undefined} calendarVisible={!pickerOpen} gardenId={garden.id} getCurrent={session ? () => ({...persistence.getCurrent(),location:garden.location}) : persistence.getCurrent} onReload={onReload}
    onSaveDetails={(details) => layout.saveBed(details, editingBed.id)} onSavePlan={(plans) => layout.saveBedPlan(editingBed.id, plans)}
    onPosition={(position) => layout.positionBed(editingBed.id, position)}
    beforeLeaving={persistence.beforeLeaving} onBack={() => {
      setEditingBedId(null);
      if (bedAdvice) setPanel('advice');
      setBedAdvice(undefined);
      if (session?.phoneBedOrigin === editingBed.id) session.onReturnToBedRecap?.();
    }} onDelete={() => removeBed(editingBed.id)}
    onCopy={clipboard.copy} copyMessage={clipboard.feedback.text} areaClipboard={areaClipboard} /></SeedbedLinksContext></CropColorContext>;

  return <CropColorContext value={cropColors}><EditorScreen
    feedback={seedbedOpen ? feedback : undefined}
    header={<>{renderHeader ? renderHeader({disabled: settingsPending, actions:<EditHistoryActions canUndo={layout.canUndo} canRedo={layout.canRedo} onUndo={undo} onRedo={redo} disabled={readOnly || leaving || settingsPending || !!persistence.status.conflict}/>}) : phone ? <><PageHeader title={shown?.name ?? layout.name} inert={history.saving}
          back={{ label: t('catalogue.backToGardens'), disabled: leaving || !!historyDraft, onClick: () => void chooseGardens() }}
          actions={<><ThemeToggle /><WorkspaceNav user={user} phoneMenu beforeSignOut={beforeSignOut}
            onChooseGardens={() => void chooseGardens()} onOpenCalendar={onOpenCalendar ? () => void openCalendar() : undefined}
            calendarDisabled={leaving || settingsPending} /></>} />
          <div className="phone-editor-controls"><EditHistoryActions canUndo={layout.canUndo} canRedo={layout.canRedo} onUndo={undo} onRedo={redo}
            disabled={readOnly || leaving || !!persistence.status.conflict} /></div>
        </> : <header data-page-header inert={history.saving} className="flex h-18 shrink-0 items-center gap-2 border-b border-stone-200 bg-white px-2 sm:grid sm:grid-cols-[16rem_minmax(0,1fr)_16rem] sm:px-4 dark:border-stone-800 dark:bg-stone-900">
          <div className="contents sm:flex sm:min-w-0 sm:items-center">
          <h1 className="sr-only text-base leading-6 font-semibold text-green-800 sm:not-sr-only sm:shrink-0 dark:text-green-400">Myco</h1>
          </div>
          <button type="button" disabled={leaving || !!historyDraft} onClick={() => void chooseGardens()}
            aria-label={t('editor.chooseGarden', { name: layout.name })} aria-haspopup="dialog" title={t('editor.chooseGardenTitle')}
            className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-2 text-center hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-green-600 disabled:cursor-default disabled:opacity-50 dark:hover:bg-stone-800">
            <span className="min-w-0">
              <span title={shown?.name ?? layout.name} className="block truncate text-base leading-6 font-semibold">{shown?.name ?? layout.name}</span>
              {(historyDraft || !history.current) && <span className="block h-4 truncate text-xs leading-4 text-stone-600 dark:text-stone-400">{historyDraft ? t('editor.historyDraft') : t('editor.historyReadOnly')}</span>}
            </span>
            {!historyDraft && <svg aria-hidden="true" className="shrink-0" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>}
          </button>
          <div className="flex shrink-0 items-center justify-end gap-1 sm:gap-2">
          <EditHistoryActions canUndo={layout.canUndo} canRedo={layout.canRedo} onUndo={undo} onRedo={redo}
            disabled={readOnly || leaving || !!persistence.status.conflict} />
          <ThemeToggle /><WorkspaceNav user={user} beforeSignOut={beforeSignOut} onChooseGardens={() => void chooseGardens()}
            onOpenCalendar={onOpenCalendar ? () => void openCalendar() : undefined} calendarDisabled={leaving || settingsPending} />
          </div>
        </header>}
        {locationOpen && <Sheet phoneFull title={t('location.title')} dismissible={!locationSaving} onClose={() => setLocationOpen(false)}>
          <p role="alert">{locationError}</p>
          <div inert={locationSaving}><GardenLocationForm initial={persistence.getCurrent().location} onSave={(location) => {
            if (locationSaving) return;
            setLocationSaving(true); setLocationError('');
            void (async () => {
              try {
                const error = await persistence.beforeLeaving(); if (error) throw new Error(error);
                const updated = await saveGardenLocation(persistence.getCurrent(), location);
                persistence.adopt(updated); setLocationOpen(false);
              } catch (error) { setLocationError(error instanceof GardenStorageError ? storageErrorText(error, t) : error instanceof Error ? error.message : t('location.failed')); }
              finally { setLocationSaving(false); }
            })();
          }} /></div>
        </Sheet>}</>}
    toolbar={seedbedOpen ? <footer inert={settingsPending} className="shrink-0 border-t border-stone-200 bg-white px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-4 dark:border-stone-800 dark:bg-stone-900">
      <nav aria-label={t('editor.gardenTools')} className="mx-auto flex max-w-7xl gap-2">
        {draftHistory && <DraftHistoryButton disabled={session?.busy} open={historyOpen} onToggle={toggleHistory} />}
        {onGardenSettings && <GardenSettingsAction disabled={session?.busy} open={settingsOpen} onClick={onGardenSettings} />}
      </nav>
    </footer> : <GardenToolbar onGardenSettings={onGardenSettings} workflowAction={session?.primaryAction} secondaryAction={session?.secondaryAction} dimensions={shown?.dimensions ?? null}
      onCalendar={session || historyDraft ? undefined : () => { setPanel(null); setResizingBedId(null); if (history.open) history.close(); else void history.show(); }} calendarOpen={history.open}
      onHistory={draftHistory ? toggleHistory : undefined} historyOpen={historyOpen} summaryOpen={summaryOpen} advice={!!advice} adviceOpen={adviceOpen} settingsOpen={settingsOpen}
      readOnly={readOnly} disabled={history.saving || session?.busy || settingsPending}
      hasSelection={!!shownSelection} showMore={!bedActionsInSidebar} onOpen={openPanel}
      onEditSelection={phone && shownSelection && !readOnly ? () => editBed(shownSelection.id) : undefined} />}>
        <div className="relative flex min-h-0 w-full flex-1 flex-col lg:flex-row">
          {seedbedOpen ? <div inert={session?.busy || settingsPending} className="flex min-h-0 min-w-0 flex-1 flex-col">
            <SeedbedPage draft={layout} location={garden.location} userId={user.id} disabled={!!persistence.status.conflict || !!session?.busy}
              onSave={(plant, seeds) => layout.updateSeedbed(current => setManualSowing(current, plant, seeds))} />
          </div> : <div inert={leaving || history.saving || session?.busy || settingsPending} className="flex min-h-0 min-w-0 flex-1">
          <CanvasNavigation scope="Garden" selected={!!shownSelection || !!selectedComposter} composterSelected={!!selectedComposter} panning={panning}
              disabled={!shown || history.saving || leaving || (history.open && !history.current && (history.loading || !!history.error))}
              onCamera={moveCamera} onPan={() => { setPanning(!panning); setResizingBedId(null); }}
              actions={<GardenBedTools selectedBedName={shownSelection?.name} resizing={!!resizingBedId && resizingBedId === selectedBedId}
                addOpen={addOpen} addComposterOpen={addComposterOpen}
                onAddComposter={canEditComposters ? () => openPanel('add-composter') : undefined}
                canAdd={!!shown?.dimensions && !readOnly && !scopeBed} canPaste={clipboard.canPaste}
                readOnly={readOnly} onAdd={() => openPanel('add')}
                onPaste={() => { setHistoryOpen(false); setPanel(null); clipboard.paste(); }}
                onEdit={() => { if (shownSelection) editBed(shownSelection.id); }}
                onResize={toggleBedResize} onMore={bedActionsInSidebar ? () => openPanel('actions') : undefined} />} />
          <div className="relative min-h-0 min-w-0 flex-1">
            <div className="pointer-events-none absolute inset-x-2 top-2 z-30 max-h-[70%] space-y-2 overflow-y-auto [&>*]:pointer-events-auto [&>*]:rounded-lg [&>*]:shadow-lg">
              {feedback}
              {clipboard.feedback.text && <div className="flex items-center justify-between gap-2 bg-white px-3 py-1 text-sm dark:bg-stone-900">
                <p role={clipboard.feedback.error ? 'alert' : 'status'}>{clipboard.feedback.text}</p>
                <button type="button" className="min-h-11 cursor-pointer px-2 underline" onClick={clipboard.dismissFeedback}>{t('editor.dismiss')}</button>
              </div>}
            </div>
            {resizeError && <p role="status" className="pointer-events-none absolute inset-x-2 bottom-2 z-20 rounded-lg border border-amber-300 bg-amber-50/95 px-3 py-2 text-sm text-amber-950 shadow-lg dark:border-amber-800 dark:bg-amber-950/95 dark:text-amber-100">{resizeError}</p>}
            {shown && (!history.open || history.current || (!history.loading && !history.error)) ? <GardenCanvas key={history.current ? 'current' : history.selected?.id} dimensions={shown.dimensions} beds={shown.beds} composters={shown.composters}
              onMoveBed={(id, position) => { if (!readOnly && (!scopeBed || scopeBed === id)) layout.moveBed(id, position); }}
              onMoveComposter={canEditComposters ? layout.moveComposter : undefined}
              onResizeBed={(id, bounds) => { if (!readOnly && (!scopeBed || scopeBed === id)) layout.resizeBed(id, bounds); }}
              onResizeBlocked={setResizeError}
              cameraCommand={cameraCommand} panning={panning}
              selectedId={selectedBedId} onSelect={selectObject} resizing={resizingBedId === selectedBedId && !!selectedBedId} readOnly={readOnly}
              onEditBed={editBed} editableBedId={scopeBed}
              onSetup={() => { if (!readOnly) openPanel('garden'); }} />
              : <div className="flex h-full items-center justify-center p-6 text-center text-sm text-stone-600 dark:text-stone-400">
                {history.loading ? '' : history.error || t('editor.noRecordedLayout', { date: history.date })}
              </div>}
          </div>
          </div>}
          {!seedbedOpen && summaryOpen && shown && <GardenSummaryPanel garden={shown} bed={bedRecap} onClose={() => setPanel(null)} />}
          {adviceOpen && advice && shown && <GardenAdvice garden={{ ...shown, location: garden.location }} gardenId={garden.id} userId={user.id}
            selectedBedId={selectedBedId} revision={session?.historyRevision ?? ''} session={advice} selection={adviceSelection} saving={!active || persistence.status.state === 'saving'}
            source={adviceSource} onClose={() => setPanel(null)}
            onOpenBed={(id, areaId, date) => {
              setAdviceSelection({ bedId: id, areaId, date });
              showBed(id, { areaId, date });
            }} />}
          {settingsOpen && <GardenSettingsPanel settings={session?.settings}
            size={!readOnly && !scopeBed ? { dimensions: layout.dimensions, onApply: layout.applyDimensions } : undefined}
            onClose={() => setPanel(null)} onPendingChange={setSettingsPending} />}
          {addOpen && <EditorSidebar open phoneFull id="garden-add-bed" title={t('editor.addBed')} focusTarget="garden-add-bed-button" onClose={() => setPanel(null)}>
            <BedForm showHeading={false} onSave={details => {
              const error = layout.saveBed(details, undefined, id => { setSelectedBedId(id); setResizingBedId(id); });
              if (!error) setPanel(null);
              return error;
            }} />
          </EditorSidebar>}
          {addComposterOpen && <EditorSidebar open phoneFull id="garden-add-composter" title={t('composter.add')}
            focusTarget="garden-add-composter-button" onClose={() => setPanel(null)}>
            <ComposterForm beds={layout.beds} onSave={details => layout.saveComposter(details, undefined, id => {
              setSelectedBedId(id);
              setPanel('composter');
            })} />
          </EditorSidebar>}
          {!seedbedOpen && panel === 'composter' && selectedComposter && <EditorSidebar open phoneFull={canEditComposters} id="garden-composter"
            title={canEditComposters ? t('composter.edit') : selectedComposter.name} focusTarget={gardenCanvasId} onClose={() => setPanel(null)}>
            {canEditComposters ? <ComposterForm key={selectedComposter.id} bin={selectedComposter} beds={layout.beds}
              onSave={details => layout.saveComposter(details, selectedComposter.id)}
              onRemove={() => { layout.deleteComposter(selectedComposter.id); selectBed(null); }} />
              : <>
                <ComposterDetails bin={selectedComposter} beds={shown?.beds ?? []} />
                {!history.current && history.selected && <ComposterFill key={`${selectedComposter.id}:${history.date}`}
                  gardenId={garden.id} binId={selectedComposter.id} day={history.date} />}
              </>}
          </EditorSidebar>}
          {historyOpen && draftHistory?.render(historyScope, () => setHistoryOpen(false))}
          {!session && <GardenHistoryInspector history={history} onReload={onReload} visible={!pickerOpen} onFullCalendar={onOpenCalendar ? () => void openCalendar() : undefined} />}
        </div>
        {!seedbedOpen && <GardenPanels draftActionsLabel={session?.draftActionsLabel} onDraftActions={session?.onDraftActions} isolated={session?.isolated} historyDraft={!!historyDraft} bedScope={scopeBed} panel={panel} onPanelChange={setPanel} layout={{ ...layout, ...(shown ?? { beds: [] }) }} user={user} readOnly={readOnly}
          gardenId={garden.id} ownerId={garden.ownerId} onLocation={historyDraft || session?.isolated ? undefined : () => { setPanel(null); setLocationOpen(true); }}
          onDeleteGarden={onDeleteGarden && !session?.isolated ? deleteCurrentGarden : undefined} onReload={onReload}
          selectedBedId={selectedBedId} clipboard={clipboard}
          onEditBed={editBed}
          onDelete={() => { if (selectedBedId) removeBed(selectedBedId); }} />}
  </EditorScreen></CropColorContext>;
}
