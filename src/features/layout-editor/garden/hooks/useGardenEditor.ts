/*
 * The garden editor's controller: the layout and its save queue, the view as one reducer, the
 * ways out, the clipboards and shortcuts, and what the editor tells its screen (each status of a
 * draft's save, the editor context). Whether an open bed's plan is unsaved is asked of the bed
 * page's handle when it matters. The saved garden, the advice planning value and the selected
 * bed are built here once. The editor's parts only draw the model it returns.
 */

import { useEffect, useImperativeHandle, useReducer, useRef } from 'react';

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { AdviceDraft } from '@/features/advice/types/gardenAdvice';
import { useCameraHandle } from '@/features/canvas/hooks/useCameraControls';
import { conflicted } from '@/features/gardens/utils/GardenSaveQueue';
import { useAreaClipboard } from '@/features/layout-editor/area/hooks/useAreaClipboard';
import type { BedPageHandle } from '@/features/layout-editor/bed/types/bedPage';
import { gardenCanvasId } from '@/features/layout-editor/garden/components/GardenCanvas';
import { useBedClipboard } from '@/features/layout-editor/garden/hooks/useBedClipboard';
import type { GardenEditorInput, GardenEditorModel } from '@/features/layout-editor/garden/types/gardenEditor';
import type { DraftEditorHost } from '@/features/layout-editor/garden/types/gardenEditorHost';
import type { GardenPersistence } from '@/features/layout-editor/garden/types/gardenLayout';
import { editorDrawing } from '@/features/layout-editor/garden/utils/editorDrawing';
import { editorSelection } from '@/features/layout-editor/garden/utils/editorSelection';
import { gardenViewReducer, startGardenView } from '@/features/layout-editor/garden/utils/gardenView';
import { gardenViewActions } from '@/features/layout-editor/garden/utils/gardenViewActions';
import { useGardenCropColors } from '@/features/layout-editor/planting/hooks/CropColorIndexContext';
import { dataError } from '@/shared/errors/dataError';
import { useChanged } from '@/shared/hooks/useChanged';
import { useLatest } from '@/shared/hooks/useLatest';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useEditorShortcuts } from '@/shared/keyboard/useEditorShortcuts';
import { useWorkspaceHelp } from '@/shared/navigation/WorkspaceHelp';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';
import { useScopedId } from '@/shared/ui/FieldScope';
import { focusIfShown } from '@/shared/ui/focusIfShown';
import { useUndoMessage } from '@/shared/ui/undoMessages';

import { useGardenDocument } from './useGardenDocument';
import { useGardenSignOutCheck } from './useGardenSignOutCheck';
import { useSettingsSave } from './useSettingsSave';
import { useSidebarLeave } from './useSidebarLeave';

export function useGardenEditor(input: GardenEditorInput): GardenEditorModel {
  const { host, active = true, garden, screenCallbacks } = input;
  const phoneLayout = usePhoneLayout();
  const navigation = useWorkspaceNavigation();
  const help = useWorkspaceHelp();
  const draft = host.kind === 'draft' ? host : undefined;
  const correction = host.kind === 'correction' ? host : undefined;
  const correctionBedId = correction?.correctionBedId;
  const bedToOpen = draft?.bedToOpen;
  const [view, send] = useReducer(gardenViewReducer, correctionBedId ?? bedToOpen?.id ?? null, startGardenView);
  const camera = useCameraHandle();
  const bedPage = useRef<BedPageHandle>(null);
  const bedUnsaved = () => !!bedPage.current?.unsaved();
  // On another page or screen the editor is kept, hidden: its Undo message is not.
  const elsewhere = !active || navigation.destination !== 'gardens';
  const undoMessage = useUndoMessage(!elsewhere);
  const canvasId = useScopedId(gardenCanvasId);
  const { layout, persistence } = useGardenDocument(garden, {
    save: host.save,
    onSaved: screenCallbacks.onSaved,
    // Any change after a removal makes "Undo" mean something else, so its message goes.
    onEdit: undoMessage.dismiss,
    // The workspace words a draft's failed save among its own messages.
    onStatus: (status) => {
      draft?.onSaveError?.(status.state === 'error' ? status.error : null);
      // Changed elsewhere: nothing may be undone until the garden is read again.
      if (conflicted(status)) undoMessage.dismiss();
    },
    busy: !!host.busy,
  });
  const cropColors = useGardenCropColors(layout.beds);
  const { sidebars, leaveForms } = useSidebarLeave(view);
  const viewActions = gardenViewActions({
    view,
    send,
    layout,
    correctionBedId,
    leaveForms,
    onBedRemoved: (id) => {
      focusIfShown(document.getElementById(canvasId));
      undoMessage.show({
        message: { key: 'editor.bedRemoved' },
        // Pressed in a later render than the one that showed it.
        onUndo: () => latest.current.restoreBed(id),
        focus: () => document.getElementById(canvasId),
      });
    },
  });
  const latest = useLatest(viewActions);
  const selection = editorSelection(view, layout, host, persistence);
  const { editingBed, flags } = selection;
  const settingsSave = useSettingsSave({
    settings: draft?.settings,
    open: flags.settingsOpen,
    onClose: () => send({ type: 'panelClosed' }),
  });
  const settingsPending = settingsSave.pending;
  useGardenSignOutCheck({ host, persistence, bedUnsaved });
  // A pending settings save holds the layout too; the camera still moves.
  const canEdit = persistence.canEdit && !settingsPending;

  if (useChanged([active, navigation.destination]) && elsewhere) send({ type: 'hidden' });
  const shortcutsEnabled =
    active && !help?.open && !editingBed && canEdit && (view.panel === null || flags.summaryOpen);
  const clipboard = useBedClipboard({
    selectedBed: editingBed ?? selection.selectedBed,
    onPaste: layout.pasteBed,
    onSelect: viewActions.select,
    enabled: shortcutsEnabled && !correctionBedId,
  });
  const areaClipboard = useAreaClipboard();
  const removable = correctionBedId ? undefined : selection.selectedBed;
  useEditorShortcuts({
    enabled: shortcutsEnabled,
    onUndo: layout.canUndo ? viewActions.undo : undefined,
    onRedo: layout.canRedo ? viewActions.redo : undefined,
    // Removal stays off while one bed is in scope; Undo does not.
    onRemove: removable ? () => viewActions.removeBed(removable.id) : undefined,
  });

  if (useChanged([bedToOpen]) && bedToOpen && !correctionBedId) {
    if (bedToOpen.id !== view.editingBedId && layout.beds.some((bed) => bed.id === bedToOpen.id))
      send({ type: 'bedShown', id: bedToOpen.id });
  }

  useImperativeHandle(host.bridge, () => ({
    beforeLeaving: async () => (bedUnsaved() ? dataError('editor.finishAreaSignout') : persistence.beforeLeaving()),
    bedUnsaved,
    lastSavedGarden: persistence.lastSavedGarden,
    getEditingBedId: () => view.editingBedId,
    adopt: persistence.adopt,
    finishSaves: persistence.beforeLeaving,
    followRename: persistence.followRename,
  }));
  // The shell names Back from the calendar and the catalogue after what the editor shows. It is
  // told from here: a bed opens from a click, an address or a bed asked for while drawing, all in
  // this editor's own state, and the shell is beside the workspace, not above the editor's events.
  const { onEditorContextChange } = screenCallbacks;
  const showsBed = !!editingBed;
  useEffect(() => {
    if (active) onEditorContextChange?.(showsBed ? 'bed' : 'garden');
  }, [active, showsBed, onEditorContextChange]);

  const savedGarden = (): SavedGarden => ({ ...persistence.lastSavedGarden(), location: garden.location });
  const resizing = !!view.resizingId && view.resizingId === view.selectedId;
  return {
    ...input,
    ...selection,
    active,
    draft,
    correction,
    phoneLayout,
    layout,
    persistence,
    cropColors,
    view,
    send,
    camera,
    clipboard,
    areaClipboard,
    settingsSave,
    settingsPending,
    bedPage,
    correctionBedId,
    locked: persistence.locked,
    canEdit,
    savedGarden,
    advicePlanning: draft && advicePlanning(draft, active, persistence, savedGarden),
    onGardenSettings:
      draft?.settings || (correction && !correctionBedId) ? () => viewActions.togglePanel('settings') : undefined,
    viewActions,
    sidebars,
    resizing,
    drawing: editorDrawing({ layout, send, viewActions, flags, correctionBedId, locked: persistence.locked, resizing }),
    moreActions: {
      onReloadVersion: correction?.onReloadVersion,
      onEditBed: viewActions.editBed,
      onDelete: () => {
        if (view.selectedId) viewActions.removeBed(view.selectedId);
      },
    },
    adviceGarden: { ...layout, location: garden.location },
    adviceRequester: { gardenId: garden.id, recordsRevision: draft?.recordsRevision ?? '' },
  };
}

// The draft the advice plans into, with its saved garden once nothing waits to be saved, and
// why upcoming work waits.
function advicePlanning(
  draft: DraftEditorHost,
  active: boolean,
  persistence: GardenPersistence,
  savedGarden: () => SavedGarden,
): AdviceDraft | undefined {
  const { advice } = draft;
  if (!advice) return undefined;
  const { state } = persistence.status;
  return {
    session: advice,
    source:
      active && state === 'saved'
        ? {
            draftId: advice.draftId,
            title: advice.title,
            version: persistence.lastSavedGarden().version,
            garden: savedGarden(),
          }
        : undefined,
    saving: !active || state === 'saving',
    saveFailed: state === 'error',
    saveConflict: persistence.locked,
  };
}
