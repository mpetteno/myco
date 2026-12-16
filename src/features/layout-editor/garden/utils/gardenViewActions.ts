/*
 * The garden editor's selection, panel and bed actions, built on each render from the view
 * state. Selecting closes the panels that belong to another selection; opening a bed or a
 * panel ends a resize.
 */

import type { Dispatch, SetStateAction } from 'react';

import type { CropIdeasSelection } from '@/features/advice/types/gardenAdvice';
import type { GardenLayout } from '@/features/layout-editor/garden/hooks/useGardenLayout';
import type { GardenView } from '@/features/layout-editor/garden/hooks/useGardenView';
import type { GardenViewActions } from '@/features/layout-editor/garden/types/gardenEditor';

/** The state the actions change. */
export type ViewActionScope = {
  readonly view: GardenView;
  readonly layout: GardenLayout;
  readonly scopeBed: string | undefined;
  readonly setPanning: Dispatch<SetStateAction<boolean>>;
  readonly setAdviceSelection: Dispatch<SetStateAction<CropIdeasSelection | undefined>>;
  /** Told once a bed was removed, with its id. */
  readonly onBedRemoved: (id: string) => void;
};

/** Every action of the editor's controls, for this render. */
export function gardenViewActions(scope: ViewActionScope): GardenViewActions {
  return { ...selectionActions(scope), ...bedActions(scope), ...panelActions(scope) };
}

// Selecting a bed or a composter, and Undo and Redo, which drop the selection.
function selectionActions({ view, layout }: ViewActionScope) {
  const { selectedBedId, panel, setResizingBedId, setPanel, setSelectedBedId, setHistoryOpen } = view;
  function selectBed(id: string | null) {
    if (id !== selectedBedId) setResizingBedId(null);
    // The bed summary closes once the selection is not a bed (none, or a composter being dragged).
    if (
      (panel === 'bed-recap' && !layout.beds.some((bed) => bed.id === id)) ||
      (id && (panel === 'recap' || panel === 'add' || panel === 'add-composter')) ||
      (id !== selectedBedId && panel === 'composter')
    )
      setPanel(null);
    setSelectedBedId(id);
  }
  function selectObject(id: string | null, { activate }: { activate: boolean }) {
    selectBed(id);
    if (activate && id && layout.composters?.some((bin) => bin.id === id)) {
      setHistoryOpen(false);
      setPanel('composter');
    }
  }
  function undo() {
    setResizingBedId(null);
    layout.undo();
    selectBed(null);
  }
  function redo() {
    setResizingBedId(null);
    layout.redo();
    selectBed(null);
  }
  return { selectBed, selectObject, undo, redo };
}

// Opening a bed in its editor, removing one and taking the removal back.
function bedActions({ view, layout, scopeBed, onBedRemoved }: ViewActionScope) {
  const { setBedAdvice, setResizingBedId, setSelectedBedId, setPanel, setEditingBedId } = view;
  function removeBed(id: string) {
    if (scopeBed || !layout.beds.some((bed) => bed.id === id)) return;
    setResizingBedId(null);
    layout.deleteBed(id);
    setSelectedBedId(null);
    setPanel(null);
    setEditingBedId(null);
    onBedRemoved(id);
  }
  function restoreBed(id: string) {
    setResizingBedId(null);
    layout.undo();
    setSelectedBedId(id);
  }
  function showBed(id: string, advice?: { areaId?: string; date: string }) {
    setBedAdvice(advice);
    setResizingBedId(null);
    setSelectedBedId(id);
    setPanel(null);
    setEditingBedId(id);
  }
  function editBed(id: string) {
    if (scopeBed && scopeBed !== id) return;
    showBed(id);
  }
  return { removeBed, restoreBed, showBed, editBed };
}

// Opening a panel or the draft history, and starting or ending a resize.
function panelActions({ view, setPanning, setAdviceSelection }: ViewActionScope) {
  const { historyOpen, setHistoryOpen, setPanel, setResizingBedId, setSelectedBedId } = view;
  function openPanel(next: Parameters<GardenViewActions['openPanel']>[0]) {
    setHistoryOpen(false);
    setResizingBedId(null);
    if (next === 'advice') setAdviceSelection(undefined);
    if (next === 'add' || next === 'add-composter') {
      setSelectedBedId(null);
      setPanning(false);
    }
    setPanel((current) => (current === next ? null : next));
  }
  function toggleBedResize() {
    setHistoryOpen(false);
    setPanel(null);
    setPanning(false);
    setResizingBedId(view.resizingBedId === view.selectedBedId ? null : view.selectedBedId);
  }
  function toggleHistory() {
    if (!historyOpen) {
      setPanel(null);
      setResizingBedId(null);
    }
    setHistoryOpen(!historyOpen);
  }
  return { openPanel, toggleBedResize, toggleHistory };
}
