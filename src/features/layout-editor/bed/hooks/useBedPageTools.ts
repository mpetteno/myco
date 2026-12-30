/*
 * Which tool the bed editor's inspector shows, and whether it is open: the selected area, the bed
 * settings, mulch or turns for several areas, the summary or advice, through the side panel's reducer (`utils/bedPanel.ts`).
 * See docs/areas.md, "Editor".
 */

import { useReducer, useState } from 'react';

import type { BedPlanActions, BedPlanView } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { useChosenTogether } from '@/features/layout-editor/bed/hooks/useChosenTogether';
import type { ChosenTogether } from '@/features/layout-editor/bed/hooks/useChosenTogether';
import { bedPanelReducer, bedPanelView, startBedPanel } from '@/features/layout-editor/bed/utils/bedPanel';
import type {
  BedEditorTool,
  BedPanelEvent,
  BedPanelView,
  ChoosingTool,
} from '@/features/layout-editor/bed/utils/bedPanel';
import { useChanged } from '@/shared/hooks/useChanged';
import { useLatest } from '@/shared/hooks/useLatest';
import type { LeaveAction } from '@/shared/navigation/workspaceNavigationContext';

/** The plan and its changes, and how wide the screen is. */
export type BedPageToolOptions = {
  readonly plan: BedPlanView;
  readonly act: BedPlanActions;
  readonly wide: boolean;
  readonly phoneLayout: boolean;
  readonly openedForAdvice: boolean;
  /** Runs what would drop a changed form of the panel, after asking about the form: maybe in a later render. */
  readonly leaveForms: (action: LeaveAction) => void;
};

/** How an area was chosen on the drawing: `openDetails` opens its fields, except on a phone. */
export type AreaChoice = { readonly openDetails?: boolean };

/** What the panel shows, and how the person moves between tools. */
export type BedPageTools = Omit<BedPanelView, 'choosing'> & {
  readonly openTool: (next: BedEditorTool) => void;
  /** Opens the selected area's fields, without resize handles. */
  readonly editArea: () => void;
  readonly addArea: () => void;
  /**
   * An area chosen on the drawing. While several are chosen for a tool, it chooses one more or leaves
   * it out, and nothing chosen ends that.
   */
  readonly chooseOnDrawing: (id: string | null, options?: AreaChoice) => void;
  readonly together: ChosenTogether;
  /** Runs what takes the selected area away or selects another: asks about a changed form of the area first. */
  readonly leaveArea: (action: LeaveAction) => void;
  /** Runs `restore`, which brings back something of an area, then selects the area and leaves the tool as it is. */
  readonly restoreArea: (id: string, restore: () => void) => void;
  /** Selects an area from a panel, leaving the tool as it is. */
  readonly selectPanelArea: (id: string | null) => void;
  /** Opens the fields of an area, on a phone too, and gives the focus to the first value to correct. */
  readonly correctArea: (id: string) => void;
  /** Goes up each time the focus goes to the first value to correct. */
  readonly corrections: number;
  readonly backToBed: () => void;
  /** Closes the inspector; on a phone, an area's fields go back to the bed. */
  readonly closeInspector: () => void;
};

/** Opened for advice, the inspector starts open on the crop ideas; otherwise on the summary. */
export function useBedPageTools(options: BedPageToolOptions): BedPageTools {
  const { plan, act, wide, phoneLayout, openedForAdvice, leaveForms } = options;
  const [panel, send] = useReducer(bedPanelReducer, openedForAdvice, startBedPanel);
  const [corrections, setCorrections] = useState(0);
  const screen = { wide, phoneLayout, selected: !!plan.selected };
  // Every deselection (Escape, Remove, Undo, Redo, removing all areas) leaves the area's fields,
  // as selectArea does, so the arrow keys to another area never bring them back.
  if (useChanged([!!plan.selected]) && !plan.selected && panel.tool === 'area') send({ type: 'deselected' });
  const view = bedPanelView(panel, screen);
  function leaveArea(action: LeaveAction) {
    if (panel.tool === 'area') leaveForms(action);
    else action(false);
  }
  // Runs `action`, which sends `event`. The panel's forms go with its tool, and those of an area
  // with the area, so they are asked about first.
  function change(event: BedPanelEvent, action: LeaveAction, otherArea = false) {
    const otherTool = bedPanelReducer(panel, event).tool !== panel.tool;
    if (otherTool) leaveForms(action);
    else if (otherArea) leaveArea(action);
    else action(false);
  }
  function openTool(tool: BedEditorTool) {
    const event: BedPanelEvent = { type: 'toolPressed', tool, screen };
    change(event, () => send(event));
  }
  // Adds to the plan as it is once a changed form was saved, which may have made room.
  const latest = useLatest({ addArea: act.addArea });
  function restoreArea(id: string, restore: () => void) {
    const event: BedPanelEvent = { type: 'areaSelected', openDetails: false, screen };
    change(
      event,
      (saved) => {
        // A save since is the last change, which is not the one to take back.
        if (saved) return;
        restore();
        act.selectArea(id);
        send(event);
      },
      id !== plan.selectedId,
    );
  }
  function selectArea(id: string | null, { openDetails = true }: AreaChoice = {}) {
    const event: BedPanelEvent = id ? { type: 'areaSelected', openDetails, screen } : { type: 'deselected' };
    change(
      event,
      () => {
        act.selectArea(id);
        send(event);
      },
      id !== plan.selectedId,
    );
  }
  function startChoosing(tool: ChoosingTool, choose: () => void) {
    const event: BedPanelEvent = { type: 'choosingStarted', tool, screen };
    change(event, () => {
      act.selectArea(null);
      choose();
      send(event);
    });
  }
  const { choosing, ...panelView } = view;
  const together = useChosenTogether({
    plan: plan.shownPlan,
    selectedId: plan.selected?.id,
    tool: choosing,
    start: startChoosing,
    stop: () => send({ type: 'deselected' }),
  });
  function chooseOnDrawing(id: string | null, choice?: AreaChoice) {
    if (choosing && id) together.toggleArea(id);
    else selectArea(id, choice);
  }
  function backToBed() {
    act.setResizing(false);
    send({ type: 'backToBed' });
  }

  return {
    ...panelView,
    openTool,
    editArea: () => {
      act.setResizing(false);
      openTool('area');
    },
    addArea: () =>
      leaveForms(() => {
        if (latest.current.addArea()) send({ type: 'fieldsOpened' });
      }),
    chooseOnDrawing,
    together,
    leaveArea,
    restoreArea,
    selectPanelArea: (id: string | null) => selectArea(id, { openDetails: false }),
    correctArea: (id: string) => {
      act.selectArea(id);
      send({ type: 'fieldsOpened' });
      setCorrections((count) => count + 1);
    },
    corrections,
    backToBed,
    closeInspector: () => {
      if (phoneLayout && view.tool === 'area') act.setResizing(false);
      send({ type: 'closed', screen });
    },
  };
}
