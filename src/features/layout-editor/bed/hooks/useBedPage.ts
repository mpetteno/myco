/*
 * The bed editor page worked out in one place for BedPage to draw: the editing core's slices,
 * the side panel, the shortcuts, when the bed may change, the way back, and the groups the
 * header, the canvas and the inspector take. Removals say so with Undo, and what would drop a
 * changed form of the inspector asks about it first. Resizing stops while rendering once the editor is
 * hidden, covered or left, and the garden asks whether the plan is unsaved through the frame's
 * handle. See docs/areas.md, "Editor".
 */

import { useImperativeHandle, useRef } from 'react';
import type { RefObject } from 'react';

import type { PlanArea } from '@/domain/layout/areaPlan';
import type { BedDetails } from '@/domain/layout/bed';
import { useBedSuggestions } from '@/features/advice/hooks/useBedSuggestions';
import type { BedAdvice } from '@/features/advice/types/bedAdvice';
import type { BedPlanEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { useBedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import type { AreaChoice, BedPageTools } from '@/features/layout-editor/bed/hooks/useBedPageTools';
import { useBedPageTools } from '@/features/layout-editor/bed/hooks/useBedPageTools';
import { useBedRemovals } from '@/features/layout-editor/bed/hooks/useBedRemovals';
import type { BedMessage } from '@/features/layout-editor/bed/hooks/useBedShortcuts';
import { useBedShortcuts } from '@/features/layout-editor/bed/hooks/useBedShortcuts';
import type { ChosenTogether } from '@/features/layout-editor/bed/hooks/useChosenTogether';
import type { BedPageInput } from '@/features/layout-editor/bed/types/bedPage';
import { saveBedDetails } from '@/features/layout-editor/bed/utils/bedDetails';
import type { BedEditorTool } from '@/features/layout-editor/bed/utils/bedPanel';
import { bedPlanReasons } from '@/features/layout-editor/bed/utils/bedPlanReasons';
import type { HistoryDirection } from '@/features/layout-editor/bed/utils/bedPlanState';
import type { BedNaming } from '@/features/layout-editor/garden/types/bedNames';
import { useChanged } from '@/shared/hooks/useChanged';
import { useLatest } from '@/shared/hooks/useLatest';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useWideLayout } from '@/shared/hooks/useWideLayout';
import type { Message, Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useWorkspaceHelp } from '@/shared/navigation/WorkspaceHelp';
import { useWorkspaceNavigation } from '@/shared/navigation/workspaceNavigationContext';
import { useUndoMessage } from '@/shared/ui/undoMessages';

/** The way back: to the bed from an area's fields, else out of the editor. */
export type BedPageBack = { readonly label: string | undefined; readonly go: () => void };

/** The canvas's tools: whether the bed may change, the settings, adding an area and choosing one. */
export type BedCanvasTools = {
  /** Stops every edit: while the editor leaves, a workflow runs, or the garden changed elsewhere. */
  readonly disabled: boolean;
  readonly settingsOpen: boolean;
  readonly openSettings: () => void;
  readonly addArea: () => void;
  /** Whether choosing an area opens its fields, as the drawing's help promises of Enter. */
  readonly choosingOpensFields: boolean;
  readonly chooseArea: (id: string | null, choice?: AreaChoice) => void;
};

/** The inspector's panel: the tool shown, its advice, and whether the garden lets it change anything. */
export type BedInspectorPanel = {
  readonly tool: BedEditorTool;
  /** Undefined lets the panel follow the screen width. */
  readonly open: boolean | undefined;
  readonly close: () => void;
  readonly together: ChosenTogether;
  /** The garden changed elsewhere: every field and action waits for Reload, though the panel still closes. */
  readonly locked: boolean;
  /** Chooses an area from the advice, leaving the tool as it is. */
  readonly selectArea: (id: string | null) => void;
  /** Goes up each time the focus goes to the first value to correct. */
  readonly corrections: number;
  /** What a copy or paste left to say, and why the plan is not saved, which a phone's panel covers. */
  readonly message: BedMessage;
  readonly reasons: readonly string[];
};

/** The bed's own settings: saving, placing, copying and deleting it. */
export type BedSettingsTool = {
  /** Saves the bed's name and size; returns why they were refused, or null. */
  readonly saveDetails: (details: BedDetails) => Message | null;
  /** How a recorded bed is renamed; without it, the name is saved with the size. */
  readonly renaming: BedNaming | undefined;
  readonly position: ((position: { xCm: number; yCm: number }) => Message | null) | undefined;
  readonly remove: () => void;
  readonly copy: () => void;
  readonly copyMessage: string;
  /** Whether the garden shows a version from its history. */
  readonly correctingRecord: boolean;
};

/** What the selected area's controls and the summary offer beside the plan's changes. */
export type BedAreaTools = {
  /** Guards removing every area. */
  readonly removeDisabled: boolean;
  readonly copy: (() => void) | undefined;
  readonly paste: (() => void) | undefined;
  /** Given for an area the recorded garden has planted, whose planting the plan would not propose again. */
  readonly replant: (() => void) | undefined;
};

/** What the bed editor page draws, and what its parts do. */
export type BedPageModel = Omit<BedPlanEditor, 'advised'> & {
  readonly suggestions: BedAdvice;
  readonly tools: BedPageTools;
  readonly message: BedMessage;
  /** Why the plan is not saved, as far as no field on the screen says it. */
  readonly reasons: readonly string[];
  /** Whether the bed may change: the garden allows it and the editor is not leaving. */
  readonly canEdit: boolean;
  /** The toolbar waits while the editor leaves or a workflow runs. */
  readonly toolDisabled: boolean;
  readonly back: BedPageBack;
  readonly canvas: BedCanvasTools;
  readonly inspector: BedInspectorPanel;
  readonly settings: BedSettingsTool;
  readonly areaTools: BedAreaTools;
  /** The element around the inspector, whose changed forms are asked about. */
  readonly inspectorRef: RefObject<HTMLDivElement | null>;
};

/** The bed editor page: see the top of this file. */
export function useBedPage({ bed, garden, host, frame, actions }: BedPageInput): BedPageModel {
  const { gardenId, lastSavedGarden, areaClipboard } = garden;
  const { active = true, workflowBusy = false, correctingRecord = false, adviceOrigin } = host;
  const { t } = useI18n();
  const navigation = useWorkspaceNavigation();
  const help = useWorkspaceHelp();
  const wide = useWideLayout();
  const phoneLayout = usePhoneLayout();
  const inspectorRef = useRef<HTMLDivElement>(null);
  const onPage = active && navigation.destination === 'gardens';
  const undoMessage = useUndoMessage(onPage && !garden.locked);
  const core = useBedEditor({
    bed,
    // Any change after a removal makes "Undo" mean something else, so its message goes.
    onEdit: undoMessage.dismiss,
    onSavePlan: actions.onSavePlan,
    beforeLeaving: actions.beforeLeaving,
    onBack: actions.onBack,
    initialAreaId: adviceOrigin?.areaId,
    correctingRecord,
    recordedAreas: host.recordedAreas,
    gardenBeds: lastSavedGarden().beds,
  });
  const { advised, ...editor } = core;
  const { plan, leave, catalogues } = editor;
  const tools = useBedPageTools({
    plan,
    act: core.act,
    wide,
    phoneLayout,
    openedForAdvice: !!adviceOrigin,
    leaveForms: (action) => navigation.requestLeave(action, inspectorRef.current),
  });
  const { location } = lastSavedGarden();
  const suggestions = useBedSuggestions(
    {
      gardenId,
      location,
      enabled: !correctingRecord,
      shown: tools.adviceOpen,
      initialDate: adviceOrigin?.date,
    },
    {
      bed,
      plan: plan.areaPlan,
      selectedId: plan.selectedId,
      componentId: advised.componentId,
      catalogue: catalogues.catalogue,
      mixtures: catalogues.mixtures,
    },
  );
  const act = useBedRemovals({ core, restoreArea: tools.restoreArea, showUndo: undoMessage.show });
  // A step that takes the selected area away asks about its changed form first; what is saved then is
  // the last change, which Undo would take back.
  const step = (direction: HistoryDirection) => () => {
    if (!core.history.dropsSelected(direction)) core.history[direction]();
    else tools.leaveArea((saved) => !saved && core.history[direction]());
  };
  const history = { ...core.history, undo: step('undo'), redo: step('redo') };
  // Leaving holds the bed too; the camera keeps working.
  const canEdit = garden.canEdit && !leave.leaving;
  const shortcuts = useBedShortcuts({
    bed,
    plan,
    act,
    history,
    areaClipboard,
    enabled: onPage && !help?.open && !navigation.leavePromptOpen && !leave.leaving && !leave.asking,
    canEdit,
    leaveArea: tools.leaveArea,
  });
  // Replants the area as it is once its changed form was saved.
  const latest = useLatest(act.replantSelected);
  const reasons = bedPlanReasons(plan, tools.fieldsShown ? plan.selected : undefined, t);
  if (useChanged([onPage]) && !onPage) act.setResizing(false);
  useImperativeHandle(frame.handle, () => ({ unsaved: () => plan.dirty }));
  return {
    ...editor,
    suggestions: { ...advised, suggestions, location },
    act,
    leave: {
      ...leave,
      keepEditing: () => {
        leave.keepEditing();
        const areaId = plan.fieldProblem?.area.id;
        // The bed's settings may hold changes of their own, which going to the area would drop.
        if (areaId) navigation.requestLeave(() => tools.correctArea(areaId));
      },
    },
    history: { ...history, canUndo: history.canUndo && canEdit, canRedo: history.canRedo && canEdit },
    tools,
    message: shortcuts.message,
    reasons,
    canEdit,
    toolDisabled: leave.leaving || workflowBusy,
    back: {
      label: backLabel(tools.editingArea, host.returnToBedRecap, t),
      go: tools.editingArea ? tools.backToBed : leave.back,
    },
    canvas: {
      disabled: !canEdit,
      settingsOpen: tools.settingsOpen,
      openSettings: () => tools.openTool('bed'),
      addArea: tools.addArea,
      choosingOpensFields: tools.choosingOpensFields,
      chooseArea: tools.chooseOnDrawing,
    },
    inspector: {
      tool: tools.tool,
      open: tools.open,
      close: tools.closeInspector,
      together: tools.together,
      locked: garden.locked,
      selectArea: tools.selectPanelArea,
      corrections: tools.corrections,
      message: shortcuts.message,
      reasons,
    },
    settings: {
      saveDetails: (details) =>
        saveBedDetails(details, {
          bed,
          dirty: plan.dirty,
          recordResize: act.recordResize,
          onSaveDetails: actions.onSaveDetails,
        }),
      renaming: actions.renaming,
      position: actions.onPosition,
      remove: actions.onDelete,
      copy: actions.onCopy,
      copyMessage: actions.copyMessage,
      correctingRecord,
    },
    areaTools: {
      removeDisabled: !canEdit,
      copy: plan.selected ? shortcuts.copyArea : undefined,
      paste: areaClipboard.hasCopy ? shortcuts.pasteArea : undefined,
      replant: isPlanted(plan.selected, host.recordedAreas) ? () => tools.leaveArea(() => latest.current()) : undefined,
    },
    inspectorRef,
  };
}

const isPlanted = (area: PlanArea | undefined, recorded: readonly PlanArea[] = []): boolean =>
  !!area && area.kind !== 'unplanted' && recorded.some(({ id, kind }) => id === area.id && kind !== 'unplanted');

// The label of the way back: to the bed from an area's fields, to the bed's recap on a phone
// that came from it, or else the header's own.
function backLabel(editingArea: boolean, returnToBedRecap: boolean | undefined, t: Translator) {
  if (editingArea) return t('editor.backBed');
  return returnToBedRecap ? t('phone.backToBedRecap') : undefined;
}
