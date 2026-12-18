/*
 * The garden editor's controller: the layout and its save queue, the view state, the ways out,
 * the clipboards and shortcuts, and what the editor tells its screen (save errors, validity,
 * the editor context). The editor's parts only draw the model it returns.
 */

import { useCallback, useEffect, useImperativeHandle, useState } from 'react';

import type { CropIdeasSelection } from '@/features/advice/types/gardenAdvice';
import { useGardenPersistence } from '@/features/gardens/hooks/useGardenPersistence';
import { useAreaClipboard } from '@/features/layout-editor/area/hooks/useAreaClipboard';
import { useBedClipboard } from '@/features/layout-editor/bed/hooks/useBedClipboard';
import { gardenCanvasId } from '@/features/layout-editor/garden/components/GardenCanvas';
import type { GardenEditorInput, GardenEditorModel } from '@/features/layout-editor/garden/types/gardenEditor';
import { gardenEditorScene } from '@/features/layout-editor/garden/utils/gardenEditorScene';
import { gardenViewActions } from '@/features/layout-editor/garden/utils/gardenViewActions';
import { useGardenCropColors } from '@/features/layout-editor/planting/hooks/CropColorContext';
import { errorText } from '@/shared/errors/dataError';
import { useChanged } from '@/shared/hooks/useChanged';
import { useLatest } from '@/shared/hooks/useLatest';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useEditorShortcuts } from '@/shared/keyboard/useEditorShortcuts';
import { useWorkspaceHelp } from '@/shared/navigation/WorkspaceHelp';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';
import { useScopedId } from '@/shared/ui/FieldScope';
import { useUndoMessage } from '@/shared/ui/undoMessages';

import { useGardenCanvasState } from './useGardenCanvasState';
import { useGardenLayout } from './useGardenLayout';
import { useGardenSignOutCheck } from './useGardenSignOutCheck';
import { useGardenView } from './useGardenView';
import { useSettingsSave } from './useSettingsSave';

export function useGardenEditor(input: GardenEditorInput): GardenEditorModel {
  const { session, active, garden, pickerOpen, actions } = input;
  const { t } = useI18n();
  const phone = usePhoneLayout();
  const navigation = useWorkspaceNavigation();
  const help = useWorkspaceHelp();
  const { bedId: scopeBed, bedToOpen, onValidityChange, onSaveError } = session;
  const view = useGardenView(scopeBed ?? bedToOpen?.id ?? null);
  const canvas = useGardenCanvasState(view.selectedBedId, view.resizingBedId);
  const [adviceSelection, setAdviceSelection] = useState<CropIdeasSelection>();
  const [bedDraftValid, setBedDraftValid] = useState(true);
  const persistence = useGardenPersistence(garden, actions.onSaved, session.save);
  // On another page or screen the editor is kept, hidden: its Undo message is not.
  const elsewhere = !active || (!!navigation && navigation.destination !== 'gardens');
  const undoMessage = useUndoMessage(!elsewhere);
  const canvasId = useScopedId(gardenCanvasId);
  const layout = useGardenLayout(
    {
      name: garden.name,
      dimensions: garden.dimensions,
      beds: garden.beds,
      seedbed: garden.seedbed,
      composters: garden.composters,
    },
    // Any change after a removal makes "Undo" mean something else, so its message goes.
    (document) => {
      undoMessage.dismiss();
      persistence.enqueue(document);
    },
  );
  const cropColors = useGardenCropColors(layout.beds);
  const handlers = gardenViewActions({
    view,
    layout,
    scopeBed,
    setPanning: canvas.setPanning,
    setAdviceSelection,
    onBedRemoved: (id) =>
      undoMessage.show({
        text: t('editor.bedRemoved'),
        // Pressed in a later render than the one that showed it.
        onUndo: () => latest.current.restoreBed(id),
        focus: () => document.getElementById(canvasId),
      }),
  });
  const latest = useLatest(handlers);
  const scene = gardenEditorScene(view, layout, session, persistence);
  const { editingBed, flags } = scene;
  const settingsSave = useSettingsSave({
    settings: session.settings,
    open: flags.settingsOpen,
    onClose: () => view.setPanel(null),
  });
  const settingsPending = settingsSave.pending;
  // Only the validity callback is a dependency: the rest of the session does not change this handler.
  const onBedValidityChange = useCallback(
    (valid: boolean) => {
      setBedDraftValid(valid);
      onValidityChange?.(valid);
    },
    [onValidityChange],
  );
  useGardenSignOutCheck({ session, persistence, editingBed, bedDraftValid });
  // Whether the layout may change now: a garden changed elsewhere locks it until Reload (the camera
  // still moves), and leaving, a running workflow or a pending settings save hold it.
  const locked = !!persistence.status.conflict;
  const canEdit = !locked && !session.busy && !settingsPending;

  if (useChanged([active, navigation?.destination]) && elsewhere) view.setResizingBedId(null);
  const shortcutsEnabled =
    active && !help?.open && !editingBed && canEdit && (view.panel === null || flags.summaryOpen) && !pickerOpen;
  const clipboard = useBedClipboard({
    selectedBed: editingBed ?? layout.beds.find((bed) => bed.id === view.selectedBedId),
    onPaste: layout.pasteBed,
    onSelect: handlers.selectBed,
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
      handlers.showBed(bedToOpen.id);
  }

  useEffect(() => {
    onSaveError?.(persistence.status.state === 'error' ? errorText(persistence.status.error, t) : null);
  }, [persistence.status, onSaveError, t]);
  const loadHistoryLayouts = session.draftHistory?.loadLayouts;
  useEffect(() => {
    if (view.historyOpen) loadHistoryLayouts?.();
  }, [view.historyOpen, loadHistoryLayouts]);
  useImperativeHandle(session.bridge, () => ({
    beforeLeaving: async () => (!bedDraftValid ? t('editor.finishAreaSignout') : persistence.beforeLeaving()),
    getCurrent: persistence.getCurrent,
    getEditingBedId: () => view.editingBedId,
    adopt: persistence.adopt,
  }));
  const { onEditorContextChange } = actions;
  useEffect(() => {
    if (active && !editingBed) onEditorContextChange?.('garden');
  }, [active, editingBed, onEditorContextChange]);

  const advice = session.advice;
  const adviceSource =
    advice && active && persistence.status.state === 'saved'
      ? {
          draftId: advice.draftId,
          title: advice.title,
          version: persistence.getCurrent().version,
          garden: { ...persistence.getCurrent(), location: garden.location },
        }
      : undefined;
  return {
    ...input,
    ...scene,
    phone,
    layout,
    persistence,
    cropColors,
    view,
    canvas,
    clipboard,
    areaClipboard,
    settingsSave,
    settingsPending,
    adviceSelection,
    setAdviceSelection,
    onBedValidityChange,
    scopeBed,
    locked,
    canEdit,
    adviceSource,
    onGardenSettings:
      session.settings || (session.hasLocalChanges && !scopeBed) ? () => handlers.openPanel('settings') : undefined,
    handlers,
  };
}
