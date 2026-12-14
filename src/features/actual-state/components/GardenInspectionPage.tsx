import { useMemo, useRef, useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';

import { transplantArea, transplantSourceCounts } from '@/domain/activities/transplantPositions';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { BedPosition } from '@/domain/layout/bedMovement';
import { composterBounds, getComposterMovePosition, saveComposterInLayout } from '@/domain/layout/composter';
import type { Composter, ComposterDetails as BinDetails } from '@/domain/layout/composter';
import { wholeGarden } from '@/domain/notes/noteModel';
import type { NoteTarget, OpenItemNotes } from '@/domain/notes/noteModel';
import { dayKey } from '@/domain/records/gardenHistory';
import type { SavePlantOutcome } from '@/domain/records/plantOutcomes';
import { remainingInSeedbed } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { inspectionDocument, inspectionKey } from '@/features/actual-state/utils/gardenInspection';
import type { BedFocus, GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { ComposterDetails } from '@/features/composters/components/ComposterDetails';
import { ComposterFill } from '@/features/composters/components/ComposterFill';
import { ComposterForm } from '@/features/composters/components/ComposterForm';
import type { ComposterChange } from '@/features/composters/utils/composterActivity';
import { GardenSettingsPanel } from '@/features/garden-workspace/components/header/GardenSettingsPanel';
import type { GardenSettingsOptions } from '@/features/garden-workspace/components/header/GardenSettingsPanel';
import type { EditorHeaderRenderer } from '@/features/garden-workspace/components/header/WorkspaceHeader';
import type { GardenWorkspaceView } from '@/features/gardens/utils/workspaceSession';
import { CanvasControl } from '@/features/layout-editor/camera/components/CanvasControl';
import { CanvasNavigation } from '@/features/layout-editor/camera/components/CanvasNavigation';
import type { CameraCommand } from '@/features/layout-editor/camera/utils/planCamera';
import { GardenCanvas, gardenCanvasId } from '@/features/layout-editor/garden/components/GardenCanvas';
import { GardenRecap } from '@/features/layout-editor/garden/components/GardenRecap';
import { GardenSettingsAction } from '@/features/layout-editor/garden/components/GardenSettingsAction';
import { GardenSummaryButton } from '@/features/layout-editor/garden/components/GardenSummaryButton';
import { GardenSummaryPanel } from '@/features/layout-editor/garden/components/GardenSummaryPanel';
import { CropColorContext, useGardenCropColors } from '@/features/layout-editor/planting/hooks/CropColorContext';
import { PhoneNoteActions } from '@/features/notes/components/PhoneNoteActions';
import { TransplantPositionPicker } from '@/features/planning/components/work/TransplantPositionPicker';
import { RecordedSeedbed } from '@/features/seedbed/components/RecordedSeedbed';
import { SeedbedPlanPreview } from '@/features/seedbed/components/SeedbedPlanPreview';
import type { SaveSeedbedAdjustment } from '@/features/seedbed/types/seedbedAdjustment';
import { useChanged } from '@/shared/hooks/useChanged';
import { useWideLayout } from '@/shared/hooks/useWideLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { bottomBar } from '@/shared/ui/classNames';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';
import { useScopedId } from '@/shared/ui/FieldScope';
import { Sheet } from '@/shared/ui/Sheet';

import { CompletedWork } from './CompletedWork';
import { calendarButtonId, calendarPanelId } from './GardenCalendar';
import type { BedTool } from './ReadOnlyBed';
import { ReadOnlyBed } from './ReadOnlyBed';
import { TimelineSelectionActions } from './TimelineSelectionActions';
import type { SelectionAction } from './TimelineSelectionActions';

type Props = {
  renderHeader: EditorHeaderRenderer;
  inspection: GardenInspection;
  view: GardenWorkspaceView;
  busy: boolean;
  loading: boolean;
  bedFocus?: BedFocus;
  onBedFocus: (bed?: BedFocus) => void;
  onDrafts: () => void;
  settings: GardenSettingsOptions;
  onAction: (action: SelectionAction, inspection: GardenInspection) => void;
  calendar: ReactNode;
  onCalendar: () => void;
  onCloseCalendar: () => void;
  calendarReviewing: boolean;
  seedbedEvents?: readonly SeedbedEvent[];
  seedbedError: boolean;
  onRefreshSeedbed: () => void;
  onSaveSeedbedAdjustment: SaveSeedbedAdjustment;
  currentLayoutId?: string;
  onPlantOutcome?: SavePlantOutcome;
  plantStatistics?: (bedId?: string, areaId?: string) => ReactNode;
  onReloadPlants?: () => void;
  garden: Pick<GardenDocument, 'name' | 'dimensions'>;
  onSaveComposters?: (composters: readonly Composter[], change: ComposterChange) => Promise<string | null>;
  onRefreshComposters?: () => Promise<void>;
  onNotes?: OpenItemNotes;
  onComposterNotes?: ComponentProps<typeof PhoneNoteActions>['onOpen'];
  directComposterId?: string;
  onCloseDirectComposter: () => void;
  visible: boolean;
  phone?: boolean;
};

export function GardenInspectionPage({
  inspection,
  view,
  busy,
  loading,
  bedFocus,
  onBedFocus,
  onDrafts,
  settings,
  onAction,
  renderHeader,
  calendar,
  onCalendar,
  onCloseCalendar,
  calendarReviewing,
  seedbedEvents,
  seedbedError,
  onRefreshSeedbed,
  onSaveSeedbedAdjustment,
  currentLayoutId,
  garden,
  onSaveComposters,
  onRefreshComposters,
  onNotes,
  onComposterNotes,
  directComposterId,
  onCloseDirectComposter,
  visible,
  phone,
  onPlantOutcome,
  plantStatistics,
  onReloadPlants,
}: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const document = inspectionDocument(inspection);
  const [noteArea, setNoteArea] = useState<{ key: string; target: NoteTarget }>();
  const [seedbedCrop, setSeedbedCrop] = useState<string>();
  const [selected, setSelected] = useState<string | null>(directComposterId ?? null);
  const [panel, setPanel] = useState<
    'summary' | 'settings' | 'more' | 'composter' | 'add-composter' | 'edit-composter' | undefined
  >(directComposterId ? 'composter' : undefined);
  const newComposterId = useRef<string>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [settingsPending, setSettingsPending] = useState(false);
  const [command, setCommand] = useState<CameraCommand>();
  const [panning, setPanning] = useState(false);
  const key = inspectionKey(inspection);
  const task = inspection.kind === 'planned' || inspection.kind === 'recorded' ? inspection.task : undefined;
  const outcome =
    inspection.kind === 'recorded' && inspection.event.bedId === bedFocus?.id
      ? inspection.event.plantOutcome
      : undefined;
  const reviewingOutcome = !!outcome && (!!calendar || inspection.date !== dayKey());
  const areaId = task?.areaId ?? outcome?.areaId;
  const bedKey = `${key}:${areaId ?? ''}:${bedFocus?.id ?? ''}`;
  const [bedTool, setBedTool] = useState<{ key: string; tool: BedTool; open: boolean }>();
  const activeBedTool = bedTool?.key === bedKey ? bedTool : undefined;
  if (useChanged([bedKey])) {
    setBedTool(undefined);
    setNoteArea(undefined);
  }
  const tool = activeBedTool?.tool ?? (reviewingOutcome ? 'area' : 'summary');
  const controlsOpen = activeBedTool?.open ?? (reviewingOutcome ? true : undefined);
  const wide = useWideLayout();
  const summaryId = useScopedId('bed-tool-recap');
  const inspectorId = useScopedId('bed-inspector');
  const calendarTriggerId = useScopedId(calendarButtonId);
  const calendarId = useScopedId(calendarPanelId);
  const addComposterButtonId = useScopedId('garden-add-composter-button');
  const addComposterPanelId = useScopedId('garden-add-composter');
  const sowingPlan =
    inspection.kind === 'planned' && inspection.task.activityType === 'seedbed_sowing' ? inspection.task : undefined;
  const seedbedSelection = inspection.kind === 'seedbed' ? inspection.task : undefined;
  const showingSeedbed = view === 'seedbed';
  const transplant =
    inspection.kind === 'recorded'
      ? seedbedEvents?.find((event) => event.layoutEventId === inspection.event.id)
      : undefined;
  const transplantPlan = inspection.kind === 'planned' ? task?.transplantBatch : undefined;
  const transplantLayout = useMemo(
    () => (transplantPlan && document && task ? transplantArea(document, task) : undefined),
    [transplantPlan, document, task],
  );
  if (useChanged([key, view, inspection, document, directComposterId])) {
    setSeedbedCrop(undefined);
    setSelected(directComposterId ?? null);
    setPanning(false);
    setCommand(undefined);
    setPanel(directComposterId ? 'composter' : undefined);
    setRemoveError(null);
  }
  const colors = useGardenCropColors(document?.beds ?? []);
  const bed = document?.beds.find((value) => value.id === bedFocus?.id);
  const selectedBed = document?.beds.find((value) => value.id === selected);
  const selectedComposter = document?.composters?.find((bin) => bin.id === selected);
  const recorded = inspection.kind === 'recorded' ? inspection.event : undefined;
  const canRecordFill = !!recorded && recorded.id === currentLayoutId && inspection.date === dayKey();
  const currentScene =
    !loading && (canRecordFill || (!currentLayoutId && inspection.kind === 'empty' && inspection.date === dayKey()));
  const saveComposters =
    currentScene && !bedFocus && !showingSeedbed && !calendar && !calendarReviewing ? onSaveComposters : undefined;
  const recordOutcome = currentScene && canRecordFill && !calendar && !calendarReviewing ? onPlantOutcome : undefined;
  const editingComposter = panel === 'edit-composter' ? selectedComposter : undefined;
  const addingComposter = panel === 'add-composter';
  const composterFormOpen = !!saveComposters && (addingComposter || !!editingComposter);
  const openNotes = currentScene && !calendar && !calendarReviewing ? onNotes : undefined;
  const currentCrop =
    showingSeedbed && seedbedCrop && inspection.date === dayKey()
      ? remainingInSeedbed(seedbedEvents ?? [], inspection.date).find((group) => group.key === seedbedCrop)
      : undefined;
  let noteTarget: NoteTarget | undefined;
  if (showingSeedbed) {
    noteTarget = currentCrop
      ? { kind: 'seedbed_crop', id: currentCrop.key, label: display.plant(currentCrop.plant) }
      : { kind: 'seedbed' };
  } else if (currentScene && bed) {
    noteTarget = noteArea?.key === bedKey ? noteArea.target : { kind: 'bed', id: bed.id, label: bed.name };
  } else if (currentScene && selectedComposter) {
    noteTarget = { kind: 'composter', id: selectedComposter.id, label: selectedComposter.name };
  } else if (currentScene && selectedBed) {
    noteTarget = { kind: 'bed', id: selectedBed.id, label: selectedBed.name };
  }
  const seedbedNotes = inspection.date === dayKey() && !calendarReviewing ? onNotes : undefined;
  const cropNotes = !seedbedError ? seedbedNotes : undefined;
  const seedbedActions = phone && showingSeedbed && !calendarReviewing && onNotes && (
    <PhoneNoteActions
      target={{ kind: 'seedbed' }}
      onOpen={(target, mode, origin) => onNotes(target, mode === 'create' ? 'new' : undefined, origin)}
    />
  );
  const openSidebarNote = showingSeedbed ? seedbedNotes : openNotes;
  const addSidebarNote = openSidebarNote && (
    <CanvasControl
      icon="add-note"
      label={t('notes.add')}
      disabled={busy}
      onClick={() => openSidebarNote(noteTarget ?? wholeGarden, 'new')}
    />
  );
  const addSidebarComposter = saveComposters && (
    <CanvasControl
      id={addComposterButtonId}
      icon="add-composter"
      label={t('composter.add')}
      aria-expanded={addingComposter}
      aria-controls={addingComposter ? addComposterPanelId : undefined}
      disabled={busy || settingsPending}
      onClick={() => {
        newComposterId.current = crypto.randomUUID();
        setSelected(null);
        setPanning(false);
        setPanel('add-composter');
      }}
    />
  );
  const notesOnlySidebar = (addSidebarNote || addSidebarComposter) && (
    <aside
      data-canvas-sidebar={showingSeedbed ? 'seedbed' : 'garden'}
      aria-label={t(showingSeedbed ? 'seedbed.title' : 'editor.gardenView')}
      className="flex shrink-0 flex-col justify-center border-r border-stone-200 bg-white p-1 dark:border-stone-800 dark:bg-stone-900"
    >
      {addSidebarNote}
      {addSidebarComposter}
    </aside>
  );
  const gardenSummaryOpen =
    !bedFocus && !showingSeedbed && !calendar && (!!document || !!plantStatistics) && panel === 'summary';
  const settingsOpen = !bedFocus && !calendar && panel === 'settings';
  const summaryActive = !!bed && !calendar && tool === 'summary' && (controlsOpen ?? wide);

  function saveComposter(details: BinDetails) {
    const id = editingComposter?.id ?? newComposterId.current;
    if (!saveComposters || !id) return t('composter.unavailable');
    const result = saveComposterInLayout(
      document ?? { ...garden, beds: [] },
      details,
      { id, editing: !!editingComposter },
      t,
    );
    if (result.error !== undefined) return result.error;
    return saveComposters(
      result.composters,
      editingComposter ? { kind: 'edited', bin: details, previous: editingComposter } : { kind: 'added', bin: details },
    );
  }

  function moveComposter(id: string, proposed: BedPosition) {
    if (!document?.composters || !saveComposters) return;
    const bin = document.composters.find((item) => item.id === id);
    if (!bin) return;
    const position = getComposterMovePosition(composterBounds(bin), proposed, [
      ...document.beds,
      ...document.composters.map(composterBounds),
    ]);
    if (!position || (position.xCm === bin.xCm && position.yCm === bin.yCm)) return;
    void saveComposters(
      document.composters.map((item) => (item.id === id ? { ...item, ...position } : item)),
      { kind: 'moved', bin },
    );
  }

  function showSummary() {
    if (calendar) onCloseCalendar();
    if (!bed) {
      setPanel((current) => (current === 'summary' ? undefined : 'summary'));
      return;
    }
    setBedTool({ key: bedKey, tool: 'summary', open: !summaryActive });
  }

  function selectGardenObject(id: string | null, { activate }: { activate: boolean }) {
    if (activate && id && document?.composters?.some((bin) => bin.id === id) && !calendarReviewing) {
      if (calendar) onCloseCalendar();
      setPanel('composter');
    } else if (panel === 'composter' || panel === 'edit-composter' || panel === 'add-composter') setPanel(undefined);
    if (Boolean(id) !== Boolean(selected) && panel === 'summary') setPanel(undefined);
    setSelected(id);
  }

  function inspectBed(id: string) {
    setPanel(undefined);
    onBedFocus(document?.beds.find((bed) => bed.id === id));
  }

  function selectBedArea(id: string | null) {
    if (id !== null) {
      if (calendar) onCloseCalendar();
      setBedTool({ key: bedKey, tool: 'area', open: true });
    } else if (tool === 'area') {
      setBedTool(undefined);
    }
  }

  return (
    <section
      data-garden-page="inspect"
      className="flex h-full min-h-0 flex-col pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]"
    >
      {renderHeader({
        title: bed?.name ?? bedFocus?.name,
        subtitle: bed ? `${bed.widthCm} × ${bed.lengthCm} cm` : undefined,
        noteTarget,
        bedId: bedFocus?.id,
        focusKey: bedFocus?.id,
        disabled: settingsPending || (!!bedFocus && busy),
        back: bedFocus ? () => onBedFocus() : undefined,
      })}
      <span data-inspection-kind={inspection.kind} className="sr-only" aria-live="polite">
        {inspection.kind === 'planned'
          ? t('timeline.planned', { date: inspection.date })
          : t(inspection.date === dayKey() ? 'workspace.current' : 'workspace.past', { date: inspection.date })}
      </span>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div inert={settingsPending} className="flex min-h-0 min-w-0 flex-1 flex-col">
          {showingSeedbed ? (
            sowingPlan ? (
              <section className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
                {seedbedActions}
                <h2 className="font-semibold">
                  {t('timeline.seedbed_sowing')} · {sowingPlan.title}
                </h2>
                <SeedbedPlanPreview type="seedbed_sowing" lines={sowingPlan.seedbedPlan ?? []} />
              </section>
            ) : (
              <div className="flex min-h-0 flex-1">
                {!phone && notesOnlySidebar}
                <RecordedSeedbed
                  events={seedbedEvents}
                  day={inspection.date}
                  noteActions={seedbedActions}
                  cropSelection={
                    cropNotes ? { selected: seedbedCrop, onSelect: setSeedbedCrop, onNotes: cropNotes } : undefined
                  }
                  selectedTaskId={seedbedSelection?.id}
                  error={seedbedError ? t('seedbed.recordedLoadFailed') : undefined}
                  disabled={busy}
                  onRefresh={onRefreshSeedbed}
                  onAdjust={onSaveSeedbedAdjustment}
                />
              </div>
            )
          ) : inspection.kind === 'work' ? (
            <CompletedWork task={inspection.task} date={inspection.date} />
          ) : (
            <CropColorContext value={colors}>
              {task?.completedTransplantPositions ? (
                <div className="shrink-0 p-2 text-sm">
                  <p>{t('timeline.actualPositionCount', { count: task.completedTransplantPositions.length })}</p>
                  {task.transplantBatch && (
                    <p>
                      {t(
                        'timeline.transplantSourceSplit',
                        transplantSourceCounts(
                          task.transplantBatch,
                          task.completedTransplantPositions.length,
                          task.completedTransplantSeedbedCount,
                        ),
                      )}
                    </p>
                  )}
                </div>
              ) : (
                transplant && <p className="shrink-0 p-2 text-sm">{t('seedbed.plannedPositions')}</p>
              )}
              {transplantPlan && transplantLayout ? (
                <div className="min-h-0 overflow-y-auto p-4">
                  <p className="mb-2 text-sm">
                    {t('timeline.transplantSourceSplit', transplantSourceCounts(transplantPlan))}
                  </p>
                  <TransplantPositionPicker layout={transplantLayout} selected={transplantPlan.positions} />
                </div>
              ) : bed && document ? (
                <ReadOnlyBed
                  key={inspection.kind === 'recorded' && inspection.date === dayKey() ? bed.id : bedKey}
                  bed={bed}
                  transplant={transplant}
                  areaId={areaId}
                  layoutKey={key}
                  onPlantOutcome={recordOutcome}
                  outcomeDisabled={busy}
                  onReloadPlants={onReloadPlants}
                  inspector={{
                    summary: (
                      <GardenRecap
                        scope="bed"
                        garden={{ ...document, name: bed.name, dimensions: bed, beds: [bed] }}
                        afterCrops={plantStatistics?.(bed.id)}
                      />
                    ),
                    areaStatistics: (area) => plantStatistics?.(bed.id, area),
                    onAreaNotes:
                      openNotes &&
                      ((target, mode) => {
                        if (phone) setBedTool({ key: bedKey, tool, open: false });
                        openNotes(target, mode);
                      }),
                    notesDisabled: busy,
                    sidebarActions: addSidebarNote,
                    onAreaSelection: (target) => setNoteArea(target ? { key: bedKey, target } : undefined),
                    tool,
                    open: controlsOpen,
                    calendarOpen: !!calendar,
                    reviewing: calendarReviewing,
                    onSelectArea: selectBedArea,
                    onHide: () => setBedTool({ key: bedKey, tool, open: false }),
                  }}
                />
              ) : document && !bedFocus ? (
                <div className="flex min-h-0 flex-1">
                  <CanvasNavigation
                    scope="Garden"
                    disabled={false}
                    selected={!!selectedBed || !!selectedComposter}
                    actions={
                      (addSidebarNote || addSidebarComposter) && (
                        <>
                          {addSidebarNote}
                          {addSidebarComposter}
                        </>
                      )
                    }
                    composterSelected={!!selectedComposter}
                    panning={panning}
                    onPan={() => setPanning(!panning)}
                    onCamera={(action) =>
                      setCommand((previous) => ({
                        action,
                        targetId: selected ?? undefined,
                        revision: (previous?.revision ?? 0) + 1,
                      }))
                    }
                  />
                  <div className="min-w-0 flex-1">
                    <GardenCanvas
                      key={key}
                      dimensions={document.dimensions}
                      beds={document.beds}
                      composters={document.composters}
                      showDimensions
                      readOnly
                      allowReadOnlyOpen
                      allowReadOnlyComposterMove
                      selectedId={selected}
                      onSelect={selectGardenObject}
                      onMoveComposter={
                        saveComposters && !busy && !settingsPending && !composterFormOpen ? moveComposter : undefined
                      }
                      onEditBed={inspectBed}
                      onMoveBed={() => {}}
                      onResizeBed={() => {}}
                      onSetup={() => {}}
                      cameraCommand={command}
                      panning={panning}
                    />
                  </div>
                </div>
              ) : (
                <div className="flex min-h-0 flex-1">
                  {!bedFocus && notesOnlySidebar}
                  <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                    {loading ? (
                      <p role="status" className="text-sm">
                        {t('workspace.readingVersion')}
                      </p>
                    ) : (
                      <>
                        <p className="text-sm">
                          {t(
                            bedFocus
                              ? 'editor.missingBedHistory'
                              : inspection.kind === 'planned'
                                ? 'workspace.planSourceMissing'
                                : 'workspace.noState',
                          )}
                        </p>
                        {!phone && !bedFocus && (
                          <div className="max-w-xs">
                            <Button onClick={onDrafts}>{t('workspace.openDrafts')}</Button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}
            </CropColorContext>
          )}
        </div>
        {gardenSummaryOpen && (
          <GardenSummaryPanel
            garden={document ?? { ...garden, beds: [] }}
            bed={selectedBed}
            afterCrops={plantStatistics?.(selectedBed?.id)}
            onClose={() => setPanel(undefined)}
          />
        )}
        {settingsOpen && (
          <GardenSettingsPanel
            settings={settings}
            onClose={() => setPanel(undefined)}
            onPendingChange={setSettingsPending}
          />
        )}
        {composterFormOpen && (
          <EditorSidebar
            open
            phoneFull
            id={addingComposter ? 'garden-add-composter' : 'garden-edit-composter'}
            title={t(addingComposter ? 'composter.add' : 'composter.edit')}
            closeDisabled={busy}
            focusTarget={addingComposter ? 'garden-add-composter-button' : gardenCanvasId}
            onClose={() => setPanel(editingComposter ? 'composter' : undefined)}
          >
            <ComposterForm
              key={editingComposter?.id}
              bin={editingComposter}
              beds={document?.beds ?? []}
              disabled={busy}
              onSave={saveComposter}
              onRemove={
                editingComposter &&
                saveComposters &&
                (() => {
                  setRemoveError(null);
                  void saveComposters(
                    (document?.composters ?? []).filter((bin) => bin.id !== editingComposter.id),
                    { kind: 'removed', bin: editingComposter },
                  ).then(setRemoveError);
                })
              }
            />
            {removeError && <p role="alert">{removeError}</p>}
          </EditorSidebar>
        )}
        {(!phone || visible) &&
          !bedFocus &&
          !showingSeedbed &&
          !calendar &&
          panel === 'composter' &&
          selectedComposter && (
            <EditorSidebar
              open
              phoneFull
              id="garden-composter-inspection"
              title={selectedComposter.name}
              focusTarget={gardenCanvasId}
              phoneBackLabel={directComposterId ? t('phone.backToRecap') : undefined}
              onClose={directComposterId ? onCloseDirectComposter : () => setPanel(undefined)}
            >
              {openNotes &&
                (phone && onComposterNotes ? (
                  <PhoneNoteActions
                    onOpen={onComposterNotes}
                    target={{ kind: 'composter', id: selectedComposter.id, label: selectedComposter.name }}
                  />
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={busy}
                    onClick={() =>
                      openNotes({ kind: 'composter', id: selectedComposter.id, label: selectedComposter.name })
                    }
                  >
                    {t('notes.title')}
                  </Button>
                ))}
              <ComposterDetails bin={selectedComposter} beds={document?.beds ?? []} />
              {saveComposters && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    setRemoveError(null);
                    setPanel('edit-composter');
                  }}
                >
                  {t('composter.edit')}
                </Button>
              )}
              {recorded && (
                <ComposterFill
                  key={`${key}:${inspection.date}:${selectedComposter.id}`}
                  gardenId={recorded.gardenId}
                  binId={selectedComposter.id}
                  day={inspection.date}
                  disabled={busy}
                  layout={canRecordFill ? { id: recorded.id, version: recorded.eventVersion ?? 1 } : undefined}
                  onRefresh={onRefreshComposters}
                />
              )}
            </EditorSidebar>
          )}
        {calendar}
      </div>
      {(!phone || !showingSeedbed) && (
        <footer inert={settingsPending} className={bottomBar}>
          <nav
            aria-label={t('editor.gardenTools')}
            className="mx-auto flex max-w-7xl gap-1 sm:gap-2 [&>button]:min-w-0 [&>button]:flex-1 [&>button]:px-1 [&>button]:text-xs sm:[&>button]:px-3 sm:[&>button]:text-sm"
          >
            {phone && onNotes && (
              <Button variant="secondary" disabled={busy} onClick={() => onNotes(noteTarget ?? wholeGarden)}>
                {t('notes.title')}
              </Button>
            )}
            {!bedFocus && selectedBed && (
              <Button onClick={() => inspectBed(selectedBed.id)}>{t('workspace.inspectBed')}</Button>
            )}
            {!showingSeedbed &&
              (bedFocus ? (
                <Button
                  variant="secondary"
                  id={summaryId}
                  disabled={!bed || calendarReviewing}
                  aria-controls={bed ? inspectorId : undefined}
                  aria-pressed={summaryActive}
                  aria-expanded={summaryActive}
                  onClick={showSummary}
                >
                  {t('editor.summary')}
                </Button>
              ) : (
                <GardenSummaryButton
                  bedSelected={!!selectedBed}
                  open={gardenSummaryOpen}
                  disabled={(!document && !plantStatistics) || calendarReviewing}
                  onToggle={showSummary}
                />
              ))}
            {!phone && (
              <>
                <Button
                  id={calendarTriggerId}
                  variant="secondary"
                  aria-pressed={!!calendar}
                  aria-expanded={!!calendar}
                  aria-controls={calendar ? calendarId : undefined}
                  onClick={() => {
                    setPanel(undefined);
                    onCalendar();
                  }}
                >
                  {t('editor.calendar')}
                </Button>
                {!bedFocus && (
                  <GardenSettingsAction
                    open={settingsOpen}
                    disabled={busy || calendarReviewing}
                    onClick={() => {
                      if (calendar) onCloseCalendar();
                      setPanel((current) => (current === 'settings' ? undefined : 'settings'));
                    }}
                  />
                )}
                <Button
                  variant="secondary"
                  aria-haspopup="dialog"
                  disabled={calendarReviewing}
                  onClick={() => {
                    if (calendar) onCloseCalendar();
                    setPanel('more');
                  }}
                >
                  {t('editor.more')}
                </Button>
              </>
            )}
          </nav>
        </footer>
      )}
      {panel === 'more' && (
        <Sheet title={t('editor.moreGardenActions')} onClose={() => setPanel(undefined)}>
          <div className="space-y-3">
            {!bedFocus && (
              <Button
                variant="secondary"
                onClick={() => {
                  setPanel(undefined);
                  onDrafts();
                }}
              >
                {t('workspace.openDrafts')}
              </Button>
            )}
            <TimelineSelectionActions
              inspection={inspection}
              busy={busy}
              summary="activity"
              onAction={(action, selection) => {
                setPanel(undefined);
                onAction(action, selection);
              }}
            />
          </div>
        </Sheet>
      )}
    </section>
  );
}
