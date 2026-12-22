/*
 * Which tool the bed editor's inspector shows, and whether it is open: the selected area, the bed
 * settings, the recap or advice, through the side panel's reducer (`utils/bedPanel.ts`).
 * See docs/areas.md, "Editor".
 */

import { useReducer } from 'react';

import type { AdviceView } from '@/features/advice/utils/adviceViews';
import type { BedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { bedPanelReducer, bedPanelView, startBedPanel } from '@/features/layout-editor/bed/utils/bedPanel';
import type { BedEditorTool, BedPanelView } from '@/features/layout-editor/bed/utils/bedPanel';
import { useChanged } from '@/shared/hooks/useChanged';

/** The editor, how wide the screen is, and whether the history panel covers the inspector. */
export type BedPageToolOptions = {
  readonly editor: BedEditor;
  readonly wide: boolean;
  readonly phone: boolean;
  readonly openedForAdvice: boolean;
  readonly recapOpen: boolean;
  readonly onCloseHistory: (() => void) | undefined;
};

/** What the panel shows, and how the person moves between tools. */
export type BedPageTools = BedPanelView & {
  readonly adviceView: AdviceView;
  readonly showAdviceView: (view: AdviceView) => void;
  readonly openTool: (next: BedEditorTool) => void;
  /** Opens the selected area's fields, without resize handles. */
  readonly editArea: () => void;
  readonly addArea: () => void;
  /** Selects an area on the canvas; activate opens its fields, unless advice or a phone is shown. */
  readonly selectArea: (id: string | null, options?: { activate?: boolean }) => void;
  /** Selects an area from a panel, leaving the tool as it is. */
  readonly selectPanelArea: (id: string | null) => void;
  readonly backToBed: () => void;
  /** Closes the inspector; on a phone, an area's fields go back to the bed. */
  readonly closeInspector: () => void;
};

/** Opened for advice, the inspector starts open on the crop ideas; otherwise on the recap. */
export function useBedPageTools(options: BedPageToolOptions): BedPageTools {
  const { editor, wide, phone, openedForAdvice, recapOpen, onCloseHistory } = options;
  const [panel, send] = useReducer(bedPanelReducer, openedForAdvice, startBedPanel);
  const { draft } = editor;
  const screen = { wide, phone, recapOpen, selected: !!draft.selected };
  // Every deselection (Escape, Remove, Undo, Redo, removing all areas) leaves the area's fields,
  // as selectArea does, so the arrow keys to another area never bring them back.
  if (useChanged([!!draft.selected]) && !draft.selected && panel.tool === 'area') send({ type: 'deselected' });
  const view = bedPanelView(panel, screen);
  function openTool(tool: BedEditorTool) {
    onCloseHistory?.();
    send({ type: 'toolPressed', tool, screen });
  }
  function selectArea(id: string | null, { activate = true }: { activate?: boolean } = {}) {
    draft.selectArea(id);
    send(id ? { type: 'areaSelected', activate, screen } : { type: 'deselected' });
  }
  function backToBed() {
    editor.setResizing(false);
    send({ type: 'backToBed' });
  }

  return {
    ...view,
    adviceView: panel.adviceView,
    showAdviceView: (adviceView: AdviceView) => send({ type: 'adviceViewChosen', view: adviceView }),
    openTool,
    editArea: () => {
      editor.setResizing(false);
      openTool('area');
    },
    addArea: () => {
      onCloseHistory?.();
      if (draft.addArea()) send({ type: 'areaAdded' });
    },
    selectArea,
    selectPanelArea: (id: string | null) => selectArea(id, { activate: false }),
    backToBed,
    closeInspector: () => {
      if (phone && view.tool === 'area') editor.setResizing(false);
      send({ type: 'closed', screen });
    },
  };
}
