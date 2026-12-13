import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { CropColorContext } from '../planting/CropColorContext';
import { useWorkspaceNavigation } from '../../shared/navigation/WorkspaceNavigation';
import { useWorkspaceHelp } from '../../shared/navigation/WorkspaceHelp';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { useEditorShortcuts } from '../../shared/keyboard/useEditorShortcuts';
import type { AreaClipboard } from '../area-editor/useAreaClipboard';
import { HistoryEditPage } from '../history/HistoryEditPage';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { EditorScreen } from '../../shared/ui/EditorScreen';
import { useWideLayout } from '../../shared/hooks/useWideLayout';
import { usePhoneLayout } from '../../shared/hooks/usePhoneLayout';
import type { Bed, BedDetails, BedPlans } from '../beds/bed';
import { MAX_AREAS } from '../area-editor/areaPlan';
import { resizeBedContents } from '../beds/resizeBedContents';
import { AreaPlanCanvas } from '../area-editor/AreaPlanCanvas';
import type { GardenSaveStatus } from '../gardens/GardenSaveQueue';
import { useBedEditor } from './useBedEditor';
import { BedEditorHeader } from './BedEditorHeader';
import { BedEditorToolbar } from './BedEditorToolbar';
import type { BedEditorTool } from './BedEditorToolbar';
import { BedEditorInspector } from './BedEditorInspector';
import { BedLeavePrompt } from './BedLeavePrompt';
import type { AreaFocus } from '../area-editor/areaViewport';
import type { CameraCommand } from '../plan-camera/planCamera';
import { BedCanvasToolbar } from './BedCanvasToolbar';
import { useGardenHistory } from '../history/useGardenHistory';
import type { SavedGarden } from '../gardens/gardenDocument';
import { BedHistoryCanvas } from './BedHistoryCanvas';
import { GardenHistoryInspector } from '../history/GardenHistoryInspector';

import type { DraftHistoryScope } from '../garden-timeline/draftHistory';
import type { DraftSource } from '../garden-timeline/gardenTimeline';
import type { GardenAdviceSession } from '../garden/GardenAdvice';
import type { EditorHeaderRenderer } from '../garden-timeline/WorkspaceHeader';
export type BedAdvicePlanning = { session: GardenAdviceSession; source?: DraftSource; saving: boolean };

type BedPageProps = { initialAdvice?: { areaId?: string; date: string }; renderHeader?: EditorHeaderRenderer; workflowActions?: ReactNode; active?: boolean; isolated?: boolean; planning?: BedAdvicePlanning; draftHistory?: { open: boolean; render: (scope: DraftHistoryScope, onSelectArea: (id: string | null) => void) => ReactNode; onToggle: () => void; onClose: () => void }; workflowBusy?: boolean; historyRevision?: string; areaClipboard: AreaClipboard; bed: Bed; userId: string; status: GardenSaveStatus; feedback: ReactNode;
  onSaveDetails: (details: BedDetails) => string | null; onSavePlan: (plans: BedPlans) => string | null;
  onPosition?: (position: { xCm: number; yCm: number }) => string | null;
  beforeLeaving: () => Promise<string | null>; onBack: () => void; onDelete: () => void; returnToBedRecap?: boolean;
  onCopy: () => void; copyMessage: string; gardenId: string; getCurrent: () => SavedGarden; onReload: () => Promise<void>;
  onEditorContextChange?: (context: 'garden' | 'bed' | 'area') => void;
  onOpenCalendar?: () => void; calendarVisible?: boolean;
  user?: import('@supabase/supabase-js').User; historyDraft?: boolean; onValidityChange?: (valid: boolean) => void };

export function BedPage({ initialAdvice, areaClipboard, bed, userId, status, feedback, onSaveDetails, onSavePlan, onPosition, beforeLeaving, onBack, onDelete, onCopy, copyMessage, gardenId,getCurrent,onReload,historyDraft=false,onValidityChange,user,onEditorContextChange,onOpenCalendar,calendarVisible=true, active=true, isolated=false, planning, draftHistory, workflowBusy = false, historyRevision, renderHeader, workflowActions, returnToBedRecap }: BedPageProps) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const navigation = useWorkspaceNavigation();
  const help = useWorkspaceHelp();
  const [shortcutFeedback, setShortcutFeedback] = useState('');
  const history = useGardenHistory(gardenId,beforeLeaving,getCurrent,bed.id);
  const calendarOpen = history.open;
  const recapOpen = !!draftHistory?.open;
  const readOnly = !history.current || history.saving;
  const editor = useBedEditor({ bed, userId, onSavePlan, beforeLeaving, onBack, initialAreaId: initialAdvice?.areaId, preserveFormat: historyDraft, gardenBeds: getCurrent().beds,
    suggestionContext: { gardenId, location: getCurrent().location, enabled: !historyDraft && !readOnly && !history.editingHistory, initialDate: initialAdvice?.date,
      revision: historyRevision ?? JSON.stringify(history.events.map((event) => [event.id, event.eventVersion])) } });
  const { draft, preview } = editor;
  useEffect(() => { onValidityChange?.(!editor.dirty); }, [editor.dirty, onValidityChange]);
  useEffect(() => () => onValidityChange?.(true), [onValidityChange]);
  const [selectedTool, setTool] = useState<BedEditorTool>(initialAdvice ? 'suggestions' : 'recap');
  const tool = selectedTool === 'area' && !draft.selected ? 'recap' : selectedTool;
  const [adviceView, setAdviceView] = useState<'upcoming' | 'cropIdeas'>(initialAdvice ? 'cropIdeas' : 'upcoming');
  const [controlsOpen, setControlsOpen] = useState<boolean | undefined>(initialAdvice ? true : undefined);
  const wide = useWideLayout();
  const phone = usePhoneLayout();
  const inspectorOpen = controlsOpen ?? wide;
  const adviceOpen = inspectorOpen && tool === 'suggestions' && !calendarOpen && !recapOpen;
  const editingArea = phone && inspectorOpen && tool === 'area' && !calendarOpen && !recapOpen;
  const toolDisabled = editor.leaving || history.saving || workflowBusy;
  const [cameraCommand, setCameraCommand] = useState<CameraCommand>();
  const [panning, setPanning] = useState(false);
  useEffect(() => { if (active) onEditorContextChange?.('bed'); }, [active, onEditorContextChange]);
  function moveCamera(action: CameraCommand['action'], targetId = draft.selectedId ?? undefined) {
    setCameraCommand((previous) => ({ action, targetId, revision: (previous?.revision ?? 0) + 1 }));
  }
  function focusArea(focus: AreaFocus) { moveCamera('focus', focus.id); }
  function copyArea() {
    if (!draft.selected) return;
    areaClipboard.copy(draft.selected);
    setShortcutFeedback(t('keyboard.areaCopied', { name: display.area(draft.selected, t) }));
  }
  function pasteArea() {
    const area = areaClipboard.paste(bed, draft.plan);
    if (!area) { setShortcutFeedback(t('keyboard.areaNoSpace')); return; }
    editor.setResizing(false);
    draft.setPlan({ ...draft.plan, areas: [...draft.plan.areas, area] });
    draft.setSelectedId(area.id);
    setShortcutFeedback(t('keyboard.areaPasted', { name: display.area(area, t) }));
  }
  useEditorShortcuts({ enabled: active && !help?.open && (!navigation || (navigation.destination === 'gardens' && !navigation.suspended)) && !readOnly && !history.editingHistory && !editor.leaving && !editor.confirmLeave && !status.conflict,
    onCopy: draft.selected ? copyArea : undefined,
    onPaste: areaClipboard.hasCopy() ? pasteArea : undefined,
    onUndo: editor.canUndo ? editor.undo : undefined,
    onRedo: editor.canRedo ? editor.redo : undefined,
    onRemove: draft.selected && !calendarOpen && !recapOpen && !workflowBusy ? draft.removeSelected : undefined,
  });
  useEffect(() => { if (!active || calendarOpen || recapOpen || history.editingHistory || (navigation && navigation.destination !== 'gardens')) editor.setResizing(false); }, [active, calendarOpen, recapOpen, history.editingHistory, navigation?.destination]);
  function openTool(next: BedEditorTool) {
    if (readOnly) return;
    draftHistory?.onClose();
    history.close();
    setControlsOpen(calendarOpen || recapOpen || tool !== next || !inspectorOpen); setTool(next);
  }
  function addArea() {
    draftHistory?.onClose();
    history.close();
    setPanning(false);
    if (draft.addArea()) {
      setTool('area');
      setControlsOpen(true);
    }
  }
  function selectArea(id: string | null, activate = true) {
    draft.setSelectedId(id);
    if (!id && tool === 'area') {
      setTool('recap');
      setControlsOpen(undefined);
    }
    if (!id || !activate || readOnly) return;
    if (phone || recapOpen || adviceOpen) return;
    if (calendarOpen) history.close();
    setTool('area');
    setControlsOpen(true);
  }

  function selectPanelArea(id: string | null) {
    selectArea(id, false);
  }

  function saveDetails(details: BedDetails) {
    const resizing = details.widthCm !== bed.widthCm || details.lengthCm !== bed.lengthCm;
    if (resizing && editor.dirty) return t('editor.finishAreaResize');
    const next = resizeBedContents(bed, { ...bed, ...details }, t);
    if (next.error) return next.error;
    const error = onSaveDetails(details);
    if (!error && resizing) {
      const selectedId = draft.selectedId;
      editor.resetFromBed(next.bed);
      draft.setSelectedId(selectedId);
    }
    return error;
  }
  function backToBed() {
    editor.setResizing(false);
    setTool('recap');
    setControlsOpen(false);
  }
  if (history.editingHistory && user) return <CropColorContext value={editor.cropColors}><HistoryEditPage key={`${history.editingHistory.event?.id ?? 'new'}:${history.editingHistory.event?.eventVersion ?? 0}`} onReload={history.reloadHistoryEdit} draft={history.editingHistory} current={getCurrent()} user={user} onBack={history.closeHistoryEdit} onSaved={history.historyEdited} /></CropColorContext>;
  return <CropColorContext value={editor.cropColors}><EditorScreen
    header={<BedEditorHeader renderHeader={renderHeader} gardenName={getCurrent().name} bed={bed} count={preview.points.length} dirty={editor.dirty} status={status} leaving={editor.leaving || history.saving} readOnly={!history.current} historyDraft={historyDraft}
      onBack={editingArea ? backToBed : editor.back} backLabel={editingArea ? t('editor.backBed') : returnToBedRecap ? t('phone.backToBedRecap') : undefined}
      user={user} onOpenCalendar={onOpenCalendar}
      canUndo={editor.canUndo && !status.conflict && !readOnly} onUndo={editor.undo} canRedo={editor.canRedo && !status.conflict && !readOnly} onRedo={editor.redo} />}
    toolbar={<BedEditorToolbar tool={tool} controlsOpen={inspectorOpen} disabled={toolDisabled} readOnly={readOnly}
      onCalendar={isolated || historyDraft ? undefined : () => { if (history.open) history.close(); else void history.show(); }} calendarOpen={calendarOpen}
      onHistory={draftHistory?.onToggle} historyOpen={recapOpen}
      onTool={openTool} workflowActions={workflowActions} onEditArea={draft.selected && ((phone && !editingArea) || adviceOpen || recapOpen) ? () => {
        editor.setResizing(false);
        openTool('area');
      } : undefined} />}>
    <div className="relative flex min-h-0 flex-1 flex-col">
    <div className="pointer-events-none absolute inset-x-2 top-2 z-30 max-h-[70%] space-y-2 overflow-y-auto [&>*]:pointer-events-auto [&>*]:rounded-lg [&>*]:shadow-lg">
    {feedback}
    {shortcutFeedback && <p role="status" className="bg-white px-3 py-2 text-sm dark:bg-stone-900">{shortcutFeedback}<button type="button" className="ml-2 min-h-11 cursor-pointer px-2 underline" onClick={() => setShortcutFeedback('')}>{t('editor.dismiss')}</button></p>}
    {editor.confirmLeave && <BedLeavePrompt onDiscard={editor.discardAndBack} onCancel={() => editor.setConfirmLeave(false)} />}
    {!calendarOpen && (draft.error || editor.validation) && <div role="alert" className="shrink-0 border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
      {draft.error || editor.validation}
      {!draft.catalogue && !draft.loading && <button type="button" className="ml-2 min-h-11 cursor-pointer px-2 underline" onClick={draft.retry}>{t('editor.retryReferences')}</button>}
    </div>}
    </div>
    <div inert={editor.leaving || workflowBusy} className="relative flex min-h-0 flex-1 flex-col lg:flex-row">
      <div hidden={!history.current} inert={!history.current} className="flex min-h-0 min-w-0 flex-1">
        <BedCanvasToolbar selected={!!draft.selected} resizing={editor.resizing} panning={panning} disabled={!!status.conflict || editor.leaving}
          editDisabled={toolDisabled || readOnly} canAdd={draft.plan.areas.length < MAX_AREAS} onAdd={addArea}
          settingsOpen={inspectorOpen && !calendarOpen && !recapOpen && tool === 'bed'} onSettings={() => openTool('bed')}
          onCamera={moveCamera} onPan={() => { setPanning(!panning); editor.setResizing(false); }}
          onResize={() => { draftHistory?.onClose(); setPanning(false); editor.setResizing(!editor.resizing); }} />
        <div className="relative min-w-0 flex-1">
          <AreaPlanCanvas bed={bed} plan={draft.plan} selectedId={draft.selectedId} resizing={editor.resizing && !status.conflict} onBounds={draft.bounds} onOpenArea={focusArea} cameraCommand={cameraCommand} panning={panning}
            onSelect={selectArea} />
          {!draft.plan.areas.length && <p className="pointer-events-none absolute inset-x-4 top-16 rounded-lg bg-white/90 p-3 text-center text-sm dark:bg-stone-900/90">{t('editor.emptyAreas')}</p>}
        </div>
      </div>
      {!history.current && <BedHistoryCanvas bed={bed} history={history} />}
      {recapOpen && draftHistory?.render({ kind: 'bed', bed, plan: draft.plan, areaId: draft.selected?.id }, selectPanelArea)}
      {history.open && <GardenHistoryInspector showClose={false} history={history} onReload={onReload} visible={calendarVisible} onFullCalendar={onOpenCalendar} />}
      <div hidden={calendarOpen || recapOpen} inert={calendarOpen || recapOpen} className={calendarOpen || recapOpen ? 'hidden' : 'contents'}><BedEditorInspector bed={bed} tool={tool} open={controlsOpen} editor={editor}
        onPosition={onPosition} onSelectArea={selectPanelArea} planning={planning}
        areaDeletionDisabled={!!status.conflict || toolDisabled || readOnly}
        adviceView={adviceView} onAdviceView={setAdviceView} historyRevision={historyRevision}
        onCopyArea={draft.selected&&!status.conflict&&!readOnly?copyArea:undefined} onPasteArea={areaClipboard.hasCopy()&&!status.conflict&&!readOnly?pasteArea:undefined}
        onClose={phone && tool === 'area' ? backToBed : () => setControlsOpen(false)}
        onSaveDetails={saveDetails} onDelete={onDelete} onCopy={onCopy} copyMessage={copyMessage} historyDraft={historyDraft} /></div>
    </div>
    </div>
  </EditorScreen></CropColorContext>;
}
