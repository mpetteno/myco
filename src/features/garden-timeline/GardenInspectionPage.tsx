import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { remainingInSeedbed } from '../seedbed/recordedSeedbed';
import { wholeGarden } from '../garden-notes/noteModel';
import type { NoteTarget, OpenItemNotes } from '../garden-notes/noteModel';
import { useEffect, useState } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { useWideLayout } from '../../shared/hooks/useWideLayout';
import { useScopedId } from '../../shared/ui/FieldScope';
import { Button } from '../../shared/ui/Button';
import { Sheet } from '../../shared/ui/Sheet';
import type { EditorHeaderRenderer } from './WorkspaceHeader';
import { GardenSettingsAction } from '../garden/GardenSettingsAction';
import { GardenCanvas, gardenCanvasId } from '../garden/GardenCanvas';
import { EditorSidebar } from '../../shared/ui/EditorSidebar';
import { ComposterDetails } from '../composters/ComposterDetails';
import { ComposterFill } from '../composters/ComposterFill';
import { GardenRecap } from '../garden/GardenRecap';
import { GardenSummaryButton, GardenSummaryPanel } from '../garden/GardenSummary';
import { GardenSettingsPanel } from './GardenSettingsPanel';
import type { GardenSettingsOptions } from './GardenSettingsPanel';
import { calendarButtonId, calendarPanelId } from './GardenCalendar';
import { CropColorContext, useGardenCropColors } from '../planting/CropColorContext';
import { CanvasControl, CanvasNavigation } from '../plan-camera/CanvasNavigation';
import type { CameraCommand } from '../plan-camera/planCamera';
import { inspectionDocument, inspectionKey } from './gardenTimeline';
import type { BedFocus, GardenInspection, GardenWorkspaceView } from './gardenTimeline';
import { dayKey } from '../history/gardenHistory';
import { CompletedWork, ReadOnlyBed } from './TimelinePreview';
import { TimelineSelectionActions } from './TimelineSelectionActions';
import type { SelectionAction } from './TimelineSelectionActions';
import type { ReactNode } from 'react';
import { RecordedSeedbed } from '../seedbed/RecordedSeedbedView';
import type { SaveSeedbedAdjustment } from '../seedbed/RecordedSeedbedView';
import { SeedbedPlanPreview } from '../seedbed/SeedbedActivityFields';
import type { SeedbedEvent } from '../seedbed/recordedSeedbed';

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
  seedbedEvents?: SeedbedEvent[];
  seedbedError: boolean;
  onRefreshSeedbed: () => void;
  onSaveSeedbedAdjustment: SaveSeedbedAdjustment;
  currentLayoutId?: string;
  onRefreshComposters?: () => Promise<void>;
  onNotes?: OpenItemNotes;
};

export function GardenInspectionPage({ inspection, view, busy, loading, bedFocus, onBedFocus, onDrafts, settings, onAction, renderHeader, calendar, onCalendar, onCloseCalendar, calendarReviewing,
  seedbedEvents, seedbedError, onRefreshSeedbed, onSaveSeedbedAdjustment, currentLayoutId, onRefreshComposters, onNotes }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const document = inspectionDocument(inspection);
  const [noteArea, setNoteArea] = useState<{ key: string; target: NoteTarget }>();
  const [seedbedCrop, setSeedbedCrop] = useState<string>();
  const [selected, setSelected] = useState<string | null>(null);
  const [panel, setPanel] = useState<'summary' | 'settings' | 'more' | 'composter'>();
  const [settingsPending, setSettingsPending] = useState(false);
  const [command, setCommand] = useState<CameraCommand>();
  const [panning, setPanning] = useState(false);
  const key = inspectionKey(inspection);
  const task = inspection.kind === 'planned' || inspection.kind === 'recorded' ? inspection.task : undefined;
  const bedKey = `${key}:${task?.areaId ?? ''}:${bedFocus?.id ?? ''}`;
  const [bedTool, setBedTool] = useState<{ key: string; tool: 'summary' | 'area'; open: boolean }>();
  const activeBedTool = bedTool?.key === bedKey ? bedTool : undefined;
  useEffect(() => { setBedTool(undefined); setNoteArea(undefined); }, [bedKey]);
  const tool = activeBedTool?.tool ?? 'summary';
  const controlsOpen = activeBedTool?.open;
  const wide = useWideLayout();
  const summaryId = useScopedId('bed-tool-recap');
  const inspectorId = useScopedId('bed-inspector');
  const calendarTriggerId = useScopedId(calendarButtonId);
  const calendarId = useScopedId(calendarPanelId);
  const sowingPlan = inspection.kind === 'planned' && inspection.task.activityType === 'seedbed_sowing' ? inspection.task : undefined;
  const seedbedSelection = inspection.kind === 'seedbed' ? inspection.task : undefined;
  const showingSeedbed = view === 'seedbed';
  const transplant = inspection.kind === 'recorded' ? seedbedEvents?.find(event => event.layoutEventId === inspection.event.id) : undefined;
  useEffect(() => {
    setSeedbedCrop(undefined); setSelected(null); setPanning(false); setCommand(undefined); setPanel(undefined);
  }, [key, view, inspection, document]);
  const colors = useGardenCropColors(document?.beds ?? []);
  const bed = document?.beds.find(value => value.id === bedFocus?.id);
  const selectedBed = document?.beds.find(value => value.id === selected);
  const selectedComposter = document?.composters?.find(bin => bin.id === selected);
  const recorded = inspection.kind === 'recorded' ? inspection.event : undefined;
  const canRecordFill = !!recorded && recorded.id === currentLayoutId && inspection.date === dayKey();
  const currentScene = !loading && (canRecordFill
    || (!currentLayoutId && inspection.kind === 'empty' && inspection.date === dayKey()));
  const openNotes = currentScene && !calendar && !calendarReviewing ? onNotes : undefined;
  const currentCrop = showingSeedbed && seedbedCrop && inspection.date === dayKey()
    ? remainingInSeedbed(seedbedEvents ?? [], inspection.date).find(group => group.key === seedbedCrop) : undefined;
  let noteTarget: NoteTarget | undefined;
  if (showingSeedbed) {
    noteTarget = currentCrop ? { kind: 'seedbed_crop', id: currentCrop.key, label: display.plant(currentCrop.plant) } : { kind: 'seedbed' };
  } else if (currentScene && bed) {
    noteTarget = noteArea?.key === bedKey ? noteArea.target : { kind: 'bed', id: bed.id, label: bed.name };
  } else if (currentScene && selectedComposter) {
    noteTarget = { kind: 'composter', id: selectedComposter.id, label: selectedComposter.name };
  } else if (currentScene && selectedBed) {
    noteTarget = { kind: 'bed', id: selectedBed.id, label: selectedBed.name };
  }
  const seedbedNotes = inspection.date === dayKey() && !calendarReviewing ? onNotes : undefined;
  const cropNotes = !seedbedError ? seedbedNotes : undefined;
  const openSidebarNote = showingSeedbed ? seedbedNotes : openNotes;
  const addSidebarNote = openSidebarNote && <CanvasControl icon="add-note" label={t('notes.add')}
    disabled={busy} onClick={() => openSidebarNote(noteTarget ?? wholeGarden, 'new')} />;
  const notesOnlySidebar = addSidebarNote && <aside data-canvas-sidebar={showingSeedbed ? 'seedbed' : 'garden'}
    aria-label={t(showingSeedbed ? 'seedbed.title' : 'editor.gardenView')}
    className="flex shrink-0 flex-col justify-center border-r border-stone-200 bg-white p-1 dark:border-stone-800 dark:bg-stone-900">
    {addSidebarNote}
  </aside>;
  const gardenSummaryOpen = !bedFocus && !showingSeedbed && !calendar && !!document && panel === 'summary';
  const settingsOpen = !bedFocus && !calendar && panel === 'settings';
  const summaryActive = !!bed && !calendar && tool === 'summary' && (controlsOpen ?? wide);

  function showSummary() {
    if (calendar) onCloseCalendar();
    if (!bed) {
      setPanel(current => current === 'summary' ? undefined : 'summary');
      return;
    }
    setBedTool({ key: bedKey, tool: 'summary', open: !summaryActive });
  }

  function selectGardenObject(id: string | null, activate: boolean) {
    if (activate && id && document?.composters?.some(bin => bin.id === id) && !calendarReviewing) {
      if (calendar) onCloseCalendar();
      setPanel('composter');
    } else if (panel === 'composter') setPanel(undefined);
    if (Boolean(id) !== Boolean(selected) && panel === 'summary') setPanel(undefined);
    setSelected(id);
  }

  function inspectBed(id: string) {
    setPanel(undefined);
    onBedFocus(document?.beds.find(bed => bed.id === id));
  }

  function selectBedArea(id: string | null) {
    if (id !== null) {
      if (calendar) onCloseCalendar();
      setBedTool({ key: bedKey, tool: 'area', open: true });
    } else if (tool === 'area') {
      setBedTool(undefined);
    }
  }

  return <section data-garden-page="inspect" className="flex h-full min-h-0 flex-col pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
    {renderHeader({ title: bed?.name ?? bedFocus?.name, subtitle: bed ? `${bed.widthCm} × ${bed.lengthCm} cm` : undefined,
      noteTarget, bedId: bedFocus?.id, focusKey: bedFocus?.id, disabled: settingsPending || (!!bedFocus && busy), back: bedFocus ? () => onBedFocus() : undefined })}
    <span data-inspection-kind={inspection.kind} className="sr-only" aria-live="polite">
      {inspection.kind === 'planned' ? t('timeline.planned', { date: inspection.date })
        : t(inspection.date === dayKey() ? 'workspace.current' : 'workspace.past', { date: inspection.date })}
    </span>
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <div inert={settingsPending} className="flex min-h-0 min-w-0 flex-1 flex-col">
        {showingSeedbed ? sowingPlan ? <section className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          <h2 className="font-semibold">{t('timeline.seedbed_sowing')} · {sowingPlan.title}</h2>
          <SeedbedPlanPreview type="seedbed_sowing" lines={sowingPlan.seedbedPlan ?? []} />
        </section> : <div className="flex min-h-0 flex-1">
          {notesOnlySidebar}
          <RecordedSeedbed events={seedbedEvents} day={inspection.date}
            cropSelection={cropNotes ? { selected: seedbedCrop, onSelect: setSeedbedCrop, onNotes: cropNotes } : undefined}
            selectedTaskId={seedbedSelection?.id} error={seedbedError ? t('seedbed.recordedLoadFailed') : undefined}
            disabled={busy} onRefresh={onRefreshSeedbed} onAdjust={onSaveSeedbedAdjustment} />
        </div>
        : inspection.kind === 'work' ? <CompletedWork task={inspection.task} date={inspection.date} />
        : <CropColorContext value={colors}>
          {transplant && <p className="shrink-0 p-2 text-sm">{t('seedbed.plannedPositions')}</p>}
          {bed && document ? <ReadOnlyBed key={bedKey} bed={bed} transplant={transplant} areaId={task?.areaId}
            inspector={{ summary: <GardenRecap scope="bed" garden={{ ...document, name: bed.name, dimensions: bed, beds: [bed] }} />,
              onAreaNotes: openNotes, notesDisabled: busy, sidebarActions: addSidebarNote,
              onAreaSelection: target => setNoteArea(target ? { key: bedKey, target } : undefined),
              tool, open: controlsOpen, calendarOpen: !!calendar, reviewing: calendarReviewing,
              onSelectArea: selectBedArea, onHide: () => setBedTool({ key: bedKey, tool, open: false }) }} /> : document && !bedFocus ? <div className="flex min-h-0 flex-1">
            <CanvasNavigation scope="Garden" disabled={false} selected={!!selectedBed || !!selectedComposter}
              actions={addSidebarNote} composterSelected={!!selectedComposter} panning={panning} onPan={() => setPanning(!panning)}
              onCamera={action => setCommand(previous => ({ action, targetId: selected ?? undefined, revision: (previous?.revision ?? 0) + 1 }))} />
            <div className="min-w-0 flex-1">
              <GardenCanvas key={key} dimensions={document.dimensions} beds={document.beds} composters={document.composters}
                readOnly allowReadOnlyOpen selectedId={selected} onSelect={selectGardenObject}
                onEditBed={inspectBed} onMoveBed={() => {}} onResizeBed={() => {}} onSetup={() => {}}
                cameraCommand={command} panning={panning} />
            </div>
          </div> : <div className="flex min-h-0 flex-1">
            {!bedFocus && notesOnlySidebar}
            <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
              {loading ? <p role="status" className="text-sm">{t('workspace.readingVersion')}</p> : <>
                <p className="text-sm">{t(bedFocus ? 'editor.missingBedHistory' : inspection.kind === 'planned' ? 'workspace.planSourceMissing' : 'workspace.noState')}</p>
                {!bedFocus && <div className="max-w-xs"><Button onClick={onDrafts}>{t('workspace.openDrafts')}</Button></div>}
              </>}
            </div>
          </div>}
        </CropColorContext>}
      </div>
      {gardenSummaryOpen && document && <GardenSummaryPanel garden={document} bed={selectedBed} onClose={() => setPanel(undefined)} />}
      {settingsOpen && <GardenSettingsPanel settings={settings} onClose={() => setPanel(undefined)} onPendingChange={setSettingsPending} />}
      {!bedFocus && !showingSeedbed && !calendar && panel === 'composter' && selectedComposter && <EditorSidebar open
        id="garden-composter-inspection" title={selectedComposter.name} focusTarget={gardenCanvasId} onClose={() => setPanel(undefined)}>
        {openNotes && <Button type="button" variant="secondary" disabled={busy}
          onClick={() => openNotes({ kind: 'composter', id: selectedComposter.id, label: selectedComposter.name })}>{t('notes.title')}</Button>}
        <ComposterDetails bin={selectedComposter} beds={document?.beds ?? []} />
        {recorded && <ComposterFill key={`${key}:${inspection.date}:${selectedComposter.id}`} gardenId={recorded.gardenId}
          binId={selectedComposter.id} day={inspection.date} disabled={busy}
          layout={canRecordFill ? { id: recorded.id, version: recorded.eventVersion ?? 1 } : undefined}
          onRefresh={onRefreshComposters} />}
      </EditorSidebar>}
      {calendar}
    </div>
    <footer inert={settingsPending} className="shrink-0 border-t border-stone-200 bg-white px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-4 dark:border-stone-800 dark:bg-stone-900">
      <nav aria-label={t('editor.gardenTools')} className="mx-auto flex max-w-7xl gap-1 [&>button]:min-w-0 [&>button]:flex-1 [&>button]:px-1 [&>button]:text-xs sm:gap-2 sm:[&>button]:px-3 sm:[&>button]:text-sm">
        {!bedFocus && selectedBed && <Button onClick={() => inspectBed(selectedBed.id)}>{t('workspace.inspectBed')}</Button>}
        {!showingSeedbed && (bedFocus
          ? <Button variant="secondary" id={summaryId} disabled={!bed || calendarReviewing} aria-controls={bed ? inspectorId : undefined}
            aria-pressed={summaryActive} aria-expanded={summaryActive} onClick={showSummary}>{t('editor.summary')}</Button>
          : <GardenSummaryButton bedSelected={!!selectedBed} open={gardenSummaryOpen} disabled={!document || calendarReviewing} onToggle={showSummary} />)}
        <Button id={calendarTriggerId} variant="secondary" aria-pressed={!!calendar} aria-expanded={!!calendar}
          aria-controls={calendar ? calendarId : undefined} onClick={() => {
          setPanel(undefined);
          onCalendar();
        }}>{t('editor.calendar')}</Button>
        {!bedFocus && <GardenSettingsAction open={settingsOpen} disabled={busy || calendarReviewing} onClick={() => {
          if (calendar) onCloseCalendar();
          setPanel(current => current === 'settings' ? undefined : 'settings');
        }} />}
        <Button variant="secondary" aria-haspopup="dialog" disabled={calendarReviewing} onClick={() => {
          if (calendar) onCloseCalendar();
          setPanel('more');
        }}>{t('editor.more')}</Button>
      </nav>
    </footer>
    {panel === 'more' && <Sheet title={t('editor.moreGardenActions')} onClose={() => setPanel(undefined)}>
      <div className="space-y-3">
        {!bedFocus && <Button variant="secondary" onClick={() => { setPanel(undefined); onDrafts(); }}>{t('workspace.openDrafts')}</Button>}
        <TimelineSelectionActions inspection={inspection} busy={busy} showRecordedDate={false} onAction={(action, selection) => {
          setPanel(undefined);
          onAction(action, selection);
        }} />
      </div>
    </Sheet>}
  </section>;
}
