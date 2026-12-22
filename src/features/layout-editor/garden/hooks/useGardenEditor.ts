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
import { useCameraHandle } from '@/features/canvas/hooks/useCanvasCamera';
import { useAreaClipboard } from '@/features/layout-editor/area/hooks/useAreaClipboard';
import { useBedClipboard } from '@/features/layout-editor/bed/hooks/useBedClipboard';
import type { BedPageHandle } from '@/features/layout-editor/bed/types/bedPage';
import { gardenCanvasId } from '@/features/layout-editor/garden/components/GardenCanvas';
import type { GardenEditorInput, GardenEditorModel } from '@/features/layout-editor/garden/types/gardenEditor';
import type { GardenPersistence } from '@/features/layout-editor/garden/types/gardenLayout';
import type { DraftGardenSession } from '@/features/layout-editor/garden/types/gardenSession';
import { gardenEditorScene } from '@/features/layout-editor/garden/utils/gardenEditorScene';
import { gardenViewReducer, startGardenView } from '@/features/layout-editor/garden/utils/gardenView';
import { gardenViewActions } from '@/features/layout-editor/garden/utils/gardenViewActions';
import { useGardenCropColors } from '@/features/layout-editor/planting/hooks/CropColorContext';
import { dataError } from '@/shared/errors/dataError';
import { useChanged } from '@/shared/hooks/useChanged';
import { useLatest } from '@/shared/hooks/useLatest';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useEditorShortcuts } from '@/shared/keyboard/useEditorShortcuts';
import { useWorkspaceHelp } from '@/shared/navigation/WorkspaceHelp';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';
import { useScopedId } from '@/shared/ui/FieldScope';
import { useUndoMessage } from '@/shared/ui/undoMessages';

import { useGardenDocument } from './useGardenDocument';
import { useGardenSignOutCheck } from './useGardenSignOutCheck';
import { useSettingsSave } from './useSettingsSave';

export function useGardenEditor(input: GardenEditorInput): GardenEditorModel {
  const { session, active = true, garden, actions } = input;
  const phoneLayout = usePhoneLayout();
  const navigation = useWorkspaceNavigation();
  const help = useWorkspaceHelp();
  const draft = session.kind === 'draft' ? session : undefined;
  const correction = session.kind === 'correction' ? session : undefined;
  const scopeBed = correction?.bedId;
  const bedToOpen = draft?.bedToOpen;
  const [view, send] = useReducer(gardenViewReducer, scopeBed ?? bedToOpen?.id ?? null, startGardenView);
  const camera = useCameraHandle();
  const bedPage = useRef<BedPageHandle>(null);
  const bedUnsaved = () => !!bedPage.current?.unsaved();
  // On another page or screen the editor is kept, hidden: its Undo message is not.
  const elsewhere = !active || navigation.destination !== 'gardens';
  const undoMessage = useUndoMessage(!elsewhere);
  const canvasId = useScopedId(gardenCanvasId);
  const { layout, persistence } = useGardenDocument(garden, {
    save: session.save,
    onSaved: actions.onSaved,
    // Any change after a removal makes "Undo" mean something else, so its message goes.
    onEdit: undoMessage.dismiss,
    // The workspace words a draft's failed save among its own messages.
    onStatus: (status) => draft?.onSaveError?.(status.state === 'error' ? status.error : null),
    busy: !!session.busy,
  });
  const cropColors = useGardenCropColors(layout.beds);
  const handlers = gardenViewActions({
    send,
    layout,
    scopeBed,
    onBedRemoved: (id) =>
      undoMessage.show({
        message: { key: 'editor.bedRemoved' },
        // Pressed in a later render than the one that showed it.
        onUndo: () => latest.current.restoreBed(id),
        focus: () => document.getElementById(canvasId),
      }),
  });
  const latest = useLatest(handlers);
  const scene = gardenEditorScene(view, layout, session, persistence);
  const { editingBed, flags } = scene;
  const settingsSave = useSettingsSave({
    settings: draft?.settings,
    open: flags.settingsOpen,
    onClose: () => send({ type: 'panelClosed' }),
  });
  const settingsPending = settingsSave.pending;
  useGardenSignOutCheck({ session, persistence, bedUnsaved });
  // A pending settings save holds the layout too; the camera still moves.
  const canEdit = persistence.canEdit && !settingsPending;

  if (useChanged([active, navigation.destination]) && elsewhere) send({ type: 'hidden' });
  const shortcutsEnabled =
    active && !help?.open && !editingBed && canEdit && (view.panel === null || flags.summaryOpen);
  const clipboard = useBedClipboard({
    selectedBed: editingBed ?? scene.selectedBed,
    onPaste: layout.pasteBed,
    onSelect: handlers.select,
    enabled: shortcutsEnabled && !scopeBed,
  });
  const areaClipboard = useAreaClipboard();
  const removable = scopeBed ? undefined : scene.selectedBed;
  useEditorShortcuts({
    enabled: shortcutsEnabled,
    onUndo: layout.canUndo ? handlers.undo : undefined,
    onRedo: layout.canRedo ? handlers.redo : undefined,
    // Removal stays off while one bed is in scope; Undo does not.
    onRemove: removable ? () => handlers.removeBed(removable.id) : undefined,
  });

  if (useChanged([bedToOpen]) && bedToOpen && !scopeBed) {
    if (bedToOpen.id !== view.editingBedId && layout.beds.some((bed) => bed.id === bedToOpen.id))
      send({ type: 'bedShown', id: bedToOpen.id });
  }

  useImperativeHandle(session.bridge, () => ({
    beforeLeaving: async () => (bedUnsaved() ? dataError('editor.finishAreaSignout') : persistence.beforeLeaving()),
    bedUnsaved,
    getCurrent: persistence.getCurrent,
    getEditingBedId: () => view.editingBedId,
    adopt: persistence.adopt,
  }));
  // The shell names Back from the calendar and the catalogue after what the editor shows. It is
  // told from here: a bed opens from a click, an address or a bed asked for while drawing, all in
  // this editor's own state, and the shell is beside the workspace, not above the editor's events.
  const { onEditorContextChange } = actions;
  const showsBed = !!editingBed;
  useEffect(() => {
    if (active) onEditorContextChange?.(showsBed ? 'bed' : 'garden');
  }, [active, showsBed, onEditorContextChange]);

  const savedGarden = (): SavedGarden => ({ ...persistence.getCurrent(), location: garden.location });
  return {
    ...input,
    ...scene,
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
    scopeBed,
    locked: persistence.locked,
    canEdit,
    savedGarden,
    advicePlanning: draft && advicePlanning(draft, active, persistence, savedGarden),
    onGardenSettings:
      draft?.settings || (correction && !scopeBed)
        ? () => send({ type: 'panelToggled', panel: 'settings' })
        : undefined,
    handlers,
  };
}

// The draft the advice plans into, with its saved garden once nothing waits to be saved, and
// why upcoming work waits.
function advicePlanning(
  draft: DraftGardenSession,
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
            version: persistence.getCurrent().version,
            garden: savedGarden(),
          }
        : undefined,
    saving: !active || state === 'saving',
    saveFailed: state === 'error',
    saveConflict: persistence.locked,
  };
}
