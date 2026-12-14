import { useCallback, useImperativeHandle, useState, useEffect } from 'react';
import type { ReactNode } from 'react';

import type { GardenDocument, SavedGarden } from '@/domain/gardens/gardenDocument';
import type { HistoryEditorOptions } from '@/features/actual-state/types/historyDraft';
import { GardenAdvice } from '@/features/advice/components/GardenAdvice';
import type { CropIdeasSelection, GardenAdviceSession } from '@/features/advice/components/GardenAdvice';
import { ComposterDetails } from '@/features/composters/components/ComposterDetails';
import { ComposterForm } from '@/features/composters/components/ComposterForm';
import type { DraftHistoryScope } from '@/features/drafts/hooks/draftHistory';
import { GardenSettingsPanel } from '@/features/garden-workspace/components/header/GardenSettingsPanel';
import type { GardenSettingsOptions } from '@/features/garden-workspace/components/header/GardenSettingsPanel';
import type { EditorHeaderRenderer } from '@/features/garden-workspace/components/header/WorkspaceHeader';
import { saveGardenLocation } from '@/features/gardens/api/gardenRepository';
import { GardenLocationForm } from '@/features/gardens/components/GardenLocationForm';
import { GardenSaveFeedback } from '@/features/gardens/components/GardenSaveFeedback';
import { useGardenPersistence } from '@/features/gardens/hooks/useGardenPersistence';
import type { EditorContext } from '@/features/gardens/utils/workspaceSession';
import { useAreaClipboard } from '@/features/layout-editor/area/hooks/useAreaClipboard';
import { BedPage } from '@/features/layout-editor/bed/components/BedPage';
import { BedForm } from '@/features/layout-editor/bed/components/inspector/BedForm';
import { useBedClipboard } from '@/features/layout-editor/bed/hooks/useBedClipboard';
import { useBedDeletion } from '@/features/layout-editor/bed/hooks/useBedDeletion';
import { CanvasNavigation } from '@/features/layout-editor/camera/components/CanvasNavigation';
import type { CameraCommand } from '@/features/layout-editor/camera/utils/planCamera';
import { useGardenLayout } from '@/features/layout-editor/garden/hooks/useGardenLayout';
import { CropColorContext, useGardenCropColors } from '@/features/layout-editor/planting/hooks/CropColorContext';
import type { AppUser } from '@/shared/account/appUser';
import { GardenStorageError, storageErrorText } from '@/shared/errors/gardenErrors';
import { useChanged } from '@/shared/hooks/useChanged';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useEditorShortcuts } from '@/shared/keyboard/useEditorShortcuts';
import { WorkspaceHelp, useWorkspaceHelp } from '@/shared/navigation/WorkspaceHelp';
import {
  WorkspaceNav,
  useWorkspaceNavigation,
  useWorkspaceBeforeSignOut,
} from '@/shared/navigation/WorkspaceNavigation';
import { ThemeToggle } from '@/shared/theme/ThemeToggle';
import { EditHistoryActions } from '@/shared/ui/EditHistoryActions';
import { EditorScreen } from '@/shared/ui/EditorScreen';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';
import { PageHeader } from '@/shared/ui/PageHeader';
import { Sheet } from '@/shared/ui/Sheet';

import { GardenBedTools } from './GardenBedTools';
import { GardenCanvas, gardenCanvasId } from './GardenCanvas';
import { GardenPanels } from './GardenPanels';
import type { GardenPanel } from './GardenPanels';
import { GardenSummaryPanel } from './GardenSummary';
import { GardenToolbar } from './GardenToolbar';

export type GardenSession = HistoryEditorOptions & {
  correctingRecordedLayout?: boolean;
  save: (current: SavedGarden, document: GardenDocument) => Promise<SavedGarden>;
  onSaveError?: (message: string | null) => void;
  renderHeader?: EditorHeaderRenderer;
  primaryAction?: ReactNode;
  secondaryAction?: ReactNode;
  onReloadVersion?: () => void;
  settings?: GardenSettingsOptions;
  isolated?: boolean;
  hasLocalChanges?: () => boolean;
  draftHistory?: {
    loadLayouts: () => void;
    render: (scope: DraftHistoryScope, onClose: () => void, onSelectArea?: (id: string | null) => void) => ReactNode;
  };
  busy?: boolean;
  historyRevision?: string;
  bedToOpen?: { id: string };
  phoneBedOrigin?: string;
  onReturnToBedRecap?: () => void;
  advice?: GardenAdviceSession;
};

type GardenPageProps = {
  session: GardenSession;
  active?: boolean;
  renderHeader?: EditorHeaderRenderer;
  user: AppUser;
  garden: SavedGarden;
  onSaved: (garden: SavedGarden) => void;
  onChooseGardens: () => void;
  pickerOpen: boolean;
  onReload: () => Promise<void>;
  onDiscardChanges: () => void;
  onEditorContextChange?: (context: EditorContext) => void;
  onOpenCalendar?: () => void;
  onDeleteGarden?: (current: SavedGarden) => Promise<void>;
};

export function GardenPage(props: GardenPageProps) {
  const help = useWorkspaceHelp();
  if (help) return <GardenEditor {...props} />;
  return (
    <WorkspaceHelp>
      <GardenEditor {...props} />
    </WorkspaceHelp>
  );
}

function GardenEditor({
  user,
  garden,
  onSaved,
  onChooseGardens,
  pickerOpen,
  onReload,
  onDiscardChanges,
  onEditorContextChange,
  onOpenCalendar,
  onDeleteGarden,
  session,
  renderHeader = session.renderHeader,
  active = true,
}: GardenPageProps) {
  const { t } = useI18n();
  const phone = usePhoneLayout();
  const navigation = useWorkspaceNavigation();
  const help = useWorkspaceHelp();
  const [locationOpen, setLocationOpen] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [locationSaving, setLocationSaving] = useState(false);
  const scopeBed = session.bedId;
  const persistence = useGardenPersistence(garden, onSaved, session.save);

  useEffect(() => {
    session.onSaveError?.(persistence.status.state === 'error' ? storageErrorText(persistence.status, t) : null);
  }, [persistence.status, session.onSaveError, t]);
  const layout = useGardenLayout(
    {
      name: garden.name,
      dimensions: garden.dimensions,
      beds: garden.beds,
      seedbed: garden.seedbed,
      composters: garden.composters,
    },
    persistence.enqueue,
  );
  const cropColors = useGardenCropColors(layout.beds);
  const bedToOpen = session.bedToOpen;
  const initialBedId = scopeBed ?? bedToOpen?.id ?? null;
  const [selectedBedId, setSelectedBedId] = useState<string | null>(initialBedId);
  const [resizingBedId, setResizingBedId] = useState<string | null>(null);
  const [cameraCommand, setCameraCommand] = useState<CameraCommand>();
  const [panning, setPanning] = useState(false);
  function moveCamera(action: CameraCommand['action']) {
    setCameraCommand((previous) => ({
      action,
      targetId: selectedBedId ?? undefined,
      revision: (previous?.revision ?? 0) + 1,
    }));
  }
  const [resizeError, setResizeError] = useState<string | null>(null);
  const [panel, setPanel] = useState<GardenPanel | null>(null);
  const [settingsPending, setSettingsPending] = useState(false);
  if (useChanged([resizingBedId, selectedBedId])) setResizeError(null);
  function selectBed(id: string | null) {
    if (id !== selectedBedId) setResizingBedId(null);
    if (
      (!id && panel === 'bed-recap') ||
      (id && (panel === 'recap' || panel === 'add' || panel === 'add-composter')) ||
      (id !== selectedBedId && panel === 'composter')
    )
      setPanel(null);
    setSelectedBedId(id);
  }
  function undo() {
    setResizingBedId(null);
    layout.undo();
    selectBed(null);
  }
  function redo() {
    setResizingBedId(null);
    layout.redo();
    selectBed(null);
  }
  const [leaving, setLeaving] = useState(false);
  const [bedAdvice, setBedAdvice] = useState<{ areaId?: string; date: string }>();
  const [adviceSelection, setAdviceSelection] = useState<CropIdeasSelection>();
  const [editingBedId, setEditingBedId] = useState<string | null>(initialBedId);
  const [historyOpen, setHistoryOpen] = useState(false);
  const draftHistory = session.draftHistory;
  const selectedBed = layout.beds.find((bed) => bed.id === selectedBedId);
  const historyScope: DraftHistoryScope = selectedBed ? { kind: 'bed', bed: selectedBed } : { kind: 'garden' };
  function toggleHistory() {
    if (!historyOpen) {
      setPanel(null);
      setResizingBedId(null);
    }
    setHistoryOpen(!historyOpen);
  }
  const loadHistoryLayouts = draftHistory?.loadLayouts;
  useEffect(() => {
    if (historyOpen) loadHistoryLayouts?.();
  }, [historyOpen, loadHistoryLayouts]);
  const shownSelection =
    !scopeBed || scopeBed === selectedBedId ? layout.beds.find((bed) => bed.id === selectedBedId) : undefined;
  const selectedComposter = layout.composters?.find((bin) => bin.id === selectedBedId);
  const canEditComposters = !scopeBed && !!session.correctingRecordedLayout && !persistence.status.conflict;
  const addComposterOpen = panel === 'add-composter' && canEditComposters;
  function selectObject(id: string | null, { activate }: { activate: boolean }) {
    selectBed(id);
    if (activate && id && layout.composters?.some((bin) => bin.id === id)) {
      setHistoryOpen(false);
      setPanel('composter');
    }
  }
  const bedActionsInSidebar = !!shownSelection && !scopeBed;
  const showMore = !bedActionsInSidebar && (!!shownSelection || !session.isolated || !!session.onReloadVersion);
  const bedRecap = panel === 'bed-recap' ? layout.beds.find((bed) => bed.id === selectedBedId) : undefined;
  const summaryOpen = panel === 'recap' || !!bedRecap;
  const settingsOpen = panel === 'settings';
  const advice = session.advice;
  const adviceOpen = !!advice && panel === 'advice';
  const addOpen = panel === 'add';
  const editingBed = layout.beds.find((bed) => bed.id === editingBedId);
  const [bedDraftValid, setBedDraftValid] = useState(true);
  const onBedValidityChange = useCallback(
    (valid: boolean) => {
      setBedDraftValid(valid);
      session.onValidityChange(valid);
    },
    [session.onValidityChange],
  );
  useImperativeHandle(session.bridge, () => ({
    beforeLeaving: async () => (!bedDraftValid ? t('editor.finishAreaSignout') : persistence.beforeLeaving()),
    getCurrent: persistence.getCurrent,
    getEditingBedId: () => editingBedId,
    adopt: persistence.adopt,
  }));
  async function beforeSignOut() {
    if (session.hasLocalChanges?.()) return t('timeline.discardHelp');
    if (editingBed && !bedDraftValid) return t('editor.finishAreaSignout');
    return persistence.beforeLeaving();
  }
  useWorkspaceBeforeSignOut(beforeSignOut);

  const elsewhere = !active || (!!navigation && navigation.destination !== 'gardens');
  if (useChanged([active, navigation?.destination]) && elsewhere) setResizingBedId(null);
  useEffect(() => {
    if (active && !editingBed) onEditorContextChange?.('garden');
  }, [active, editingBed, onEditorContextChange]);

  function removeBed(id: string) {
    if (scopeBed) return;
    setResizingBedId(null);
    layout.deleteBed(id);
    setSelectedBedId(null);
    setPanel(null);
    setEditingBedId(null);
  }
  const shortcutsEnabled =
    active &&
    !help?.open &&
    !editingBed &&
    !leaving &&
    !locationOpen &&
    !persistence.status.conflict &&
    (panel === null || summaryOpen) &&
    !pickerOpen;
  useBedDeletion(selectedBed?.id ?? null, removeBed, shortcutsEnabled && !scopeBed);
  const clipboard = useBedClipboard({
    selectedBed: editingBed ?? layout.beds.find((bed) => bed.id === selectedBedId),
    onPaste: layout.pasteBed,
    onSelect: selectBed,
    enabled: shortcutsEnabled && !scopeBed,
  });
  const areaClipboard = useAreaClipboard();
  useEditorShortcuts({
    enabled: shortcutsEnabled,
    onUndo: layout.canUndo ? undo : undefined,
    onRedo: layout.canRedo ? redo : undefined,
  });

  function showBed(id: string, advice?: { areaId?: string; date: string }) {
    setBedAdvice(advice);
    setResizingBedId(null);
    setSelectedBedId(id);
    setPanel(null);
    setEditingBedId(id);
  }

  function editBed(id: string) {
    if (scopeBed && scopeBed !== id) return;
    showBed(id);
  }

  if (useChanged([bedToOpen]) && bedToOpen && !scopeBed) {
    if (bedToOpen.id !== editingBedId && layout.beds.some((bed) => bed.id === bedToOpen.id)) showBed(bedToOpen.id);
  }

  function openPanel(next: GardenPanel) {
    setHistoryOpen(false);
    setResizingBedId(null);
    if (next === 'advice') setAdviceSelection(undefined);
    if (next === 'add' || next === 'add-composter') {
      setSelectedBedId(null);
      setPanning(false);
    }
    setPanel((current) => (current === next ? null : next));
  }

  function toggleBedResize() {
    setHistoryOpen(false);
    setPanel(null);
    setPanning(false);
    setResizingBedId(resizingBedId === selectedBedId ? null : selectedBedId);
  }

  const onGardenSettings =
    session.settings || (session.hasLocalChanges && !scopeBed) ? () => openPanel('settings') : undefined;

  async function chooseGardens() {
    if (leaving) return;
    setLeaving(true);
    const error = await persistence.beforeLeaving();
    if (!error) {
      setPanel(null);
      onChooseGardens();
    }
    setLeaving(false);
  }
  async function openCalendar() {
    if (leaving || !onOpenCalendar) return;
    setLeaving(true);
    setPanel(null);
    try {
      if (!(await persistence.beforeLeaving())) onOpenCalendar();
    } finally {
      setLeaving(false);
    }
  }
  async function deleteCurrentGarden() {
    const error = await persistence.beforeLeaving();
    if (error) throw new GardenStorageError(error, { conflict: persistence.status.conflict });
    await onDeleteGarden?.(persistence.getCurrent());
  }
  const feedback = (
    <GardenSaveFeedback
      status={persistence.status}
      onRetry={persistence.beforeLeaving}
      onReload={onReload}
      onDiscardChanges={onDiscardChanges}
    />
  );
  const adviceSource =
    advice && active && persistence.status.state === 'saved'
      ? {
          draftId: advice.draftId,
          title: advice.title,
          version: persistence.getCurrent().version,
          garden: { ...persistence.getCurrent(), location: garden.location },
        }
      : undefined;
  if (editingBed)
    return (
      <CropColorContext value={cropColors}>
        <BedPage
          key={editingBed.id}
          bed={editingBed}
          user={user}
          userId={user.id}
          status={persistence.status}
          feedback={feedback}
          initialAdvice={bedAdvice}
          renderHeader={renderHeader}
          workflowActions={
            session.secondaryAction ? (
              <>
                {session.primaryAction}
                {session.secondaryAction}
              </>
            ) : undefined
          }
          active={active}
          planning={
            advice && {
              session: advice,
              source: adviceSource,
              saving: !active || persistence.status.state === 'saving',
            }
          }
          returnToBedRecap={session.phoneBedOrigin === editingBed.id}
          draftHistory={
            draftHistory && {
              open: historyOpen,
              render: (scope, onSelectArea) => draftHistory.render(scope, () => setHistoryOpen(false), onSelectArea),
              onToggle: toggleHistory,
              onClose: () => setHistoryOpen(false),
            }
          }
          workflowBusy={session.busy}
          historyRevision={session.historyRevision}
          onEditorContextChange={onEditorContextChange}
          historyDraft={!!session.hasLocalChanges}
          onValidityChange={onBedValidityChange}
          onOpenCalendar={onOpenCalendar ? () => void openCalendar() : undefined}
          gardenId={garden.id}
          getCurrent={() => ({ ...persistence.getCurrent(), location: garden.location })}
          onSaveDetails={(details) => layout.saveBed(details, editingBed.id)}
          onSavePlan={(plans) => layout.saveBedPlan(editingBed.id, plans)}
          onPosition={(position) => layout.positionBed(editingBed.id, position)}
          beforeLeaving={persistence.beforeLeaving}
          onBack={() => {
            setEditingBedId(null);
            if (bedAdvice) setPanel('advice');
            setBedAdvice(undefined);
            if (session.phoneBedOrigin === editingBed.id) session.onReturnToBedRecap?.();
          }}
          onDelete={() => removeBed(editingBed.id)}
          onCopy={clipboard.copy}
          copyMessage={clipboard.feedback.text}
          areaClipboard={areaClipboard}
        />
      </CropColorContext>
    );

  return (
    <CropColorContext value={cropColors}>
      <EditorScreen
        header={
          <>
            {renderHeader ? (
              renderHeader({
                disabled: settingsPending,
                actions: (
                  <EditHistoryActions
                    canUndo={layout.canUndo}
                    canRedo={layout.canRedo}
                    onUndo={undo}
                    onRedo={redo}
                    disabled={leaving || settingsPending || !!persistence.status.conflict}
                  />
                ),
              })
            ) : phone ? (
              <>
                <PageHeader
                  title={layout.name}
                  back={{ label: t('catalogue.backToGardens'), disabled: leaving, onClick: () => void chooseGardens() }}
                  actions={
                    <>
                      <ThemeToggle />
                      <WorkspaceNav
                        user={user}
                        phoneMenu
                        beforeSignOut={beforeSignOut}
                        onChooseGardens={() => void chooseGardens()}
                        onOpenCalendar={onOpenCalendar ? () => void openCalendar() : undefined}
                        calendarDisabled={leaving || settingsPending}
                      />
                    </>
                  }
                />
                <div className="phone-editor-controls">
                  <EditHistoryActions
                    canUndo={layout.canUndo}
                    canRedo={layout.canRedo}
                    onUndo={undo}
                    onRedo={redo}
                    disabled={leaving || !!persistence.status.conflict}
                  />
                </div>
              </>
            ) : (
              <header
                data-page-header
                className="flex h-18 shrink-0 items-center gap-2 border-b border-stone-200 bg-white px-2 sm:grid sm:grid-cols-[16rem_minmax(0,1fr)_16rem] sm:px-4 dark:border-stone-800 dark:bg-stone-900"
              >
                <div className="contents sm:flex sm:min-w-0 sm:items-center">
                  <h1 className="sr-only text-base leading-6 font-semibold text-green-800 sm:not-sr-only sm:shrink-0 dark:text-green-400">
                    Myco
                  </h1>
                </div>
                <button
                  type="button"
                  disabled={leaving}
                  onClick={() => void chooseGardens()}
                  aria-label={t('editor.chooseGarden', { name: layout.name })}
                  aria-haspopup="dialog"
                  title={t('editor.chooseGardenTitle')}
                  className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-2 text-center hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-green-600 disabled:cursor-default disabled:opacity-50 dark:hover:bg-stone-800"
                >
                  <span className="min-w-0">
                    <span title={layout.name} className="block truncate text-base leading-6 font-semibold">
                      {layout.name}
                    </span>
                  </span>
                  <svg
                    aria-hidden="true"
                    className="shrink-0"
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>
                <div className="flex shrink-0 items-center justify-end gap-1 sm:gap-2">
                  <EditHistoryActions
                    canUndo={layout.canUndo}
                    canRedo={layout.canRedo}
                    onUndo={undo}
                    onRedo={redo}
                    disabled={leaving || !!persistence.status.conflict}
                  />
                  <ThemeToggle />
                  <WorkspaceNav
                    user={user}
                    beforeSignOut={beforeSignOut}
                    onChooseGardens={() => void chooseGardens()}
                    onOpenCalendar={onOpenCalendar ? () => void openCalendar() : undefined}
                    calendarDisabled={leaving || settingsPending}
                  />
                </div>
              </header>
            )}
            {locationOpen && (
              <Sheet
                phoneFull
                title={t('location.title')}
                dismissible={!locationSaving}
                onClose={() => setLocationOpen(false)}
              >
                <p role="alert">{locationError}</p>
                <div inert={locationSaving}>
                  <GardenLocationForm
                    initial={persistence.getCurrent().location}
                    onSave={(location) => {
                      if (locationSaving) return;
                      setLocationSaving(true);
                      setLocationError('');
                      void (async () => {
                        try {
                          const error = await persistence.beforeLeaving();
                          if (error) throw new Error(error);
                          const updated = await saveGardenLocation(persistence.getCurrent(), location);
                          persistence.adopt(updated);
                          setLocationOpen(false);
                        } catch (error) {
                          setLocationError(
                            error instanceof GardenStorageError
                              ? storageErrorText(error, t)
                              : error instanceof Error
                                ? error.message
                                : t('location.failed'),
                          );
                        } finally {
                          setLocationSaving(false);
                        }
                      })();
                    }}
                  />
                </div>
              </Sheet>
            )}
          </>
        }
        toolbar={
          <GardenToolbar
            onGardenSettings={onGardenSettings}
            workflowAction={session.primaryAction}
            secondaryAction={session.secondaryAction}
            dimensions={layout.dimensions}
            onHistory={draftHistory ? toggleHistory : undefined}
            historyOpen={historyOpen}
            summaryOpen={summaryOpen}
            advice={!!advice}
            adviceOpen={adviceOpen}
            settingsOpen={settingsOpen}
            disabled={session.busy || settingsPending}
            hasSelection={!!shownSelection}
            showMore={showMore}
            onOpen={openPanel}
            onEditSelection={phone && shownSelection ? () => editBed(shownSelection.id) : undefined}
          />
        }
      >
        <div className="relative flex min-h-0 w-full flex-1 flex-col lg:flex-row">
          <div inert={leaving || session.busy || settingsPending} className="flex min-h-0 min-w-0 flex-1">
            <CanvasNavigation
              scope="Garden"
              selected={!!shownSelection || !!selectedComposter}
              composterSelected={!!selectedComposter}
              panning={panning}
              disabled={leaving}
              onCamera={moveCamera}
              onPan={() => {
                setPanning(!panning);
                setResizingBedId(null);
              }}
              actions={
                <GardenBedTools
                  selectedBedName={shownSelection?.name}
                  resizing={!!resizingBedId && resizingBedId === selectedBedId}
                  addOpen={addOpen}
                  addComposterOpen={addComposterOpen}
                  onAddComposter={canEditComposters ? () => openPanel('add-composter') : undefined}
                  canAdd={!!layout.dimensions && !scopeBed}
                  canPaste={clipboard.canPaste}
                  onAdd={() => openPanel('add')}
                  onPaste={() => {
                    setHistoryOpen(false);
                    setPanel(null);
                    clipboard.paste();
                  }}
                  onEdit={() => {
                    if (shownSelection) editBed(shownSelection.id);
                  }}
                  onResize={toggleBedResize}
                  onMore={bedActionsInSidebar ? () => openPanel('actions') : undefined}
                />
              }
            />
            <div className="relative min-h-0 min-w-0 flex-1">
              <div className="pointer-events-none absolute inset-x-2 top-2 z-30 max-h-[70%] space-y-2 overflow-y-auto [&>*]:pointer-events-auto [&>*]:rounded-lg [&>*]:shadow-lg">
                {feedback}
                {clipboard.feedback.text && (
                  <div className="flex items-center justify-between gap-2 bg-white px-3 py-1 text-sm dark:bg-stone-900">
                    <p role={clipboard.feedback.error ? 'alert' : 'status'}>{clipboard.feedback.text}</p>
                    <button
                      type="button"
                      className="min-h-11 cursor-pointer px-2 underline"
                      onClick={clipboard.dismissFeedback}
                    >
                      {t('editor.dismiss')}
                    </button>
                  </div>
                )}
              </div>
              {resizeError && (
                <p
                  role="status"
                  className="pointer-events-none absolute inset-x-2 bottom-2 z-20 rounded-lg border border-amber-300 bg-amber-50/95 px-3 py-2 text-sm text-amber-950 shadow-lg dark:border-amber-800 dark:bg-amber-950/95 dark:text-amber-100"
                >
                  {resizeError}
                </p>
              )}
              <GardenCanvas
                dimensions={layout.dimensions}
                beds={layout.beds}
                composters={layout.composters}
                showDimensions
                onMoveBed={(id, position) => {
                  if (!scopeBed || scopeBed === id) layout.moveBed(id, position);
                }}
                onMoveComposter={canEditComposters ? layout.moveComposter : undefined}
                onResizeBed={(id, bounds) => {
                  if (!scopeBed || scopeBed === id) layout.resizeBed(id, bounds);
                }}
                onResizeBlocked={setResizeError}
                cameraCommand={cameraCommand}
                panning={panning}
                selectedId={selectedBedId}
                onSelect={selectObject}
                resizing={resizingBedId === selectedBedId && !!selectedBedId}
                onEditBed={editBed}
                editableBedId={scopeBed}
                onSetup={() => openPanel('garden')}
              />
            </div>
          </div>
          {summaryOpen && <GardenSummaryPanel garden={layout} bed={bedRecap} onClose={() => setPanel(null)} />}
          {adviceOpen && advice && (
            <GardenAdvice
              garden={{ ...layout, location: garden.location }}
              gardenId={garden.id}
              userId={user.id}
              selectedBedId={selectedBedId}
              revision={session.historyRevision ?? ''}
              session={advice}
              selection={adviceSelection}
              saving={!active || persistence.status.state === 'saving'}
              source={adviceSource}
              onClose={() => setPanel(null)}
              onOpenBed={(id, areaId, date) => {
                setAdviceSelection({ bedId: id, areaId, date });
                showBed(id, { areaId, date });
              }}
            />
          )}
          {settingsOpen && (
            <GardenSettingsPanel
              settings={session.settings}
              size={!scopeBed ? { dimensions: layout.dimensions, onApply: layout.applyDimensions } : undefined}
              onClose={() => setPanel(null)}
              onPendingChange={setSettingsPending}
            />
          )}
          {addOpen && (
            <EditorSidebar
              open
              phoneFull
              id="garden-add-bed"
              title={t('editor.addBed')}
              focusTarget="garden-add-bed-button"
              onClose={() => setPanel(null)}
            >
              <BedForm
                showHeading={false}
                onSave={(details) => {
                  const error = layout.saveBed(details, undefined, (id) => {
                    setSelectedBedId(id);
                    setResizingBedId(id);
                  });
                  if (!error) setPanel(null);
                  return error;
                }}
              />
            </EditorSidebar>
          )}
          {addComposterOpen && (
            <EditorSidebar
              open
              phoneFull
              id="garden-add-composter"
              title={t('composter.add')}
              focusTarget="garden-add-composter-button"
              onClose={() => setPanel(null)}
            >
              <ComposterForm
                beds={layout.beds}
                onSave={(details) =>
                  layout.saveComposter(details, undefined, (id) => {
                    setSelectedBedId(id);
                    setPanel('composter');
                  })
                }
              />
            </EditorSidebar>
          )}
          {panel === 'composter' && selectedComposter && (
            <EditorSidebar
              open
              phoneFull={canEditComposters}
              id="garden-composter"
              title={canEditComposters ? t('composter.edit') : selectedComposter.name}
              focusTarget={gardenCanvasId}
              onClose={() => setPanel(null)}
            >
              {canEditComposters ? (
                <ComposterForm
                  key={selectedComposter.id}
                  bin={selectedComposter}
                  beds={layout.beds}
                  onSave={(details) => layout.saveComposter(details, selectedComposter.id)}
                  onRemove={() => {
                    layout.deleteComposter(selectedComposter.id);
                    selectBed(null);
                  }}
                />
              ) : (
                <ComposterDetails bin={selectedComposter} beds={layout.beds} />
              )}
            </EditorSidebar>
          )}
          {historyOpen && draftHistory?.render(historyScope, () => setHistoryOpen(false))}
        </div>
        {
          <GardenPanels
            onReloadVersion={session.onReloadVersion}
            isolated={session.isolated}
            bedScope={scopeBed}
            panel={panel}
            onPanelChange={setPanel}
            layout={layout}
            user={user}
            gardenId={garden.id}
            ownerId={garden.ownerId}
            onLocation={
              session.isolated
                ? undefined
                : () => {
                    setPanel(null);
                    setLocationOpen(true);
                  }
            }
            onDeleteGarden={onDeleteGarden && !session.isolated ? deleteCurrentGarden : undefined}
            onReload={onReload}
            selectedBedId={selectedBedId}
            clipboard={clipboard}
            onEditBed={editBed}
            onDelete={() => {
              if (selectedBedId) removeBed(selectedBedId);
            }}
          />
        }
      </EditorScreen>
    </CropColorContext>
  );
}
