/*
 * Which tool the bed editor's inspector shows, and whether it is open: the selected area, the bed
 * settings, the recap or advice. See docs/areas.md, "Editor".
 */

import { useState } from 'react';

import type { AdviceView } from '@/features/advice/utils/adviceViews';
import type { BedEditorTool } from '@/features/layout-editor/bed/components/inspector/BedEditorToolbar';
import type { BedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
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

/** The tool shown, whether the inspector is open, and how the person moves between tools. */
export type BedPageTools = {
  readonly tool: BedEditorTool;
  /** Undefined until the person opens or closes the inspector: it then follows the screen width. */
  readonly controlsOpen: boolean | undefined;
  readonly inspectorOpen: boolean;
  readonly adviceOpen: boolean;
  /** Whether a phone shows the selected area's fields in place of the bed. */
  readonly editingArea: boolean;
  readonly adviceView: AdviceView;
  readonly setAdviceView: (view: AdviceView) => void;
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
  const [selectedTool, setTool] = useState<BedEditorTool>(openedForAdvice ? 'suggestions' : 'recap');
  const [adviceView, setAdviceView] = useState<AdviceView>(openedForAdvice ? 'cropIdeas' : 'upcoming');
  const [controlsOpen, setControlsOpen] = useState<boolean | undefined>(openedForAdvice ? true : undefined);
  const { draft } = editor;
  // Every deselection (Escape, Remove, Undo, Redo, removing all areas) leaves the area's fields,
  // as selectArea does, so the arrow keys to another area never bring them back.
  if (useChanged([!!draft.selected]) && !draft.selected && selectedTool === 'area') {
    setTool('recap');
    setControlsOpen(undefined);
  }
  const tool = selectedTool === 'area' && !draft.selected ? 'recap' : selectedTool;
  const inspectorOpen = controlsOpen ?? wide;
  const adviceOpen = inspectorOpen && tool === 'suggestions' && !recapOpen;
  const editingArea = phone && inspectorOpen && tool === 'area' && !recapOpen;
  function openTool(next: BedEditorTool) {
    onCloseHistory?.();
    setControlsOpen(recapOpen || tool !== next || !inspectorOpen);
    setTool(next);
  }
  function selectArea(id: string | null, { activate = true }: { activate?: boolean } = {}) {
    draft.setSelectedId(id);
    if (!id && tool === 'area') {
      setTool('recap');
      setControlsOpen(undefined);
    }
    if (!id || !activate) return;
    if (phone || recapOpen || adviceOpen) return;
    setTool('area');
    setControlsOpen(true);
  }
  function backToBed() {
    editor.setResizing(false);
    setTool('recap');
    setControlsOpen(false);
  }

  return {
    tool,
    controlsOpen,
    inspectorOpen,
    adviceOpen,
    editingArea,
    adviceView,
    setAdviceView,
    openTool,
    editArea: () => {
      editor.setResizing(false);
      openTool('area');
    },
    addArea: () => {
      onCloseHistory?.();
      if (draft.addArea()) {
        setTool('area');
        setControlsOpen(true);
      }
    },
    selectArea,
    selectPanelArea: (id: string | null) => selectArea(id, { activate: false }),
    backToBed,
    closeInspector: phone && tool === 'area' ? backToBed : () => setControlsOpen(false),
  };
}
