/*
 * What the garden editor shows, as one reducer of named events: the selected bed or composter,
 * the bed being resized, the bed open in its editor with the advice it was opened for, the advice
 * panel's selection, the open panel, the draft history, the pan mode and why the last resize was
 * refused. Selecting closes the panels of another selection; opening a bed, a panel or the
 * history ends a resize; a change of the selection or of the bed being resized drops the refused
 * resize's message. An event that changes nothing gives the same state back. See
 * docs/planting.md, "Lay out the garden".
 */

import type { CropIdeasSelection } from '@/features/advice/types/gardenAdvice';
import type { GardenPanel } from '@/features/layout-editor/garden/types/gardenPanel';
import { sameMessage } from '@/shared/i18n/i18n';
import type { Message } from '@/shared/i18n/i18n';

/** The area and day a bed was opened for from the advice panel. */
export type AdviceOrigin = { readonly areaId?: string; readonly date: string };

/** What the garden editor shows. */
export type GardenViewState = {
  /** A bed's or a composter's id. */
  readonly selectedId: string | null;
  readonly resizingId: string | null;
  readonly editingBedId: string | null;
  readonly adviceOrigin: AdviceOrigin | undefined;
  /** What the advice panel shows; it outlives the bed opened from it. */
  readonly adviceSelection: CropIdeasSelection | undefined;
  readonly panel: GardenPanel | null;
  readonly historyOpen: boolean;
  readonly panning: boolean;
  readonly resizeError: Message | null;
};

/** What a selected id is in the layout. */
export type SelectionTarget = 'bed' | 'composter' | undefined;

/** One thing that happened in the editor. */
export type GardenViewEvent =
  // `openDetails`: chosen on the canvas, so a composter opens its panel.
  | {
      readonly type: 'selected';
      readonly id: string | null;
      readonly target: SelectionTarget;
      readonly openDetails: boolean;
    }
  | { readonly type: 'bedShown'; readonly id: string; readonly advice?: AdviceOrigin }
  | { readonly type: 'bedClosed' }
  | { readonly type: 'bedRemoved' }
  | { readonly type: 'bedRestored'; readonly id: string }
  | { readonly type: 'bedAdded'; readonly id: string }
  | { readonly type: 'composterAdded'; readonly id: string }
  | { readonly type: 'panelToggled'; readonly panel: GardenPanel }
  | { readonly type: 'panelClosed' }
  | { readonly type: 'resizeToggled' }
  | { readonly type: 'historyToggled' }
  | { readonly type: 'historyClosed' }
  // Undo or Redo changed the layout.
  | { readonly type: 'historyStepped' }
  | { readonly type: 'panToggled' }
  | { readonly type: 'pasted' }
  | { readonly type: 'resizeRefused'; readonly message: Message | null }
  // The editor is no longer shown.
  | { readonly type: 'hidden' };

// What makes two views the same.
const viewKeys = [
  'selectedId',
  'resizingId',
  'editingBedId',
  'adviceOrigin',
  'adviceSelection',
  'panel',
  'historyOpen',
  'panning',
  'resizeError',
] as const satisfies readonly (keyof GardenViewState)[];

/** The view of an editor opened on a bed, or on the whole garden. */
export function startGardenView(bedId: string | null): GardenViewState {
  return {
    selectedId: bedId,
    resizingId: null,
    editingBedId: bedId,
    adviceOrigin: undefined,
    adviceSelection: undefined,
    panel: null,
    historyOpen: false,
    panning: false,
    resizeError: null,
  };
}

export function gardenViewReducer(state: GardenViewState, event: GardenViewEvent): GardenViewState {
  const next = changed(state, event);
  const moved = next.selectedId !== state.selectedId || next.resizingId !== state.resizingId;
  const result = moved && next.resizeError !== null ? { ...next, resizeError: null } : next;
  return sameView(state, result) ? state : result;
}

// The view after one event, before the refused resize's message is dropped.
function changed(state: GardenViewState, event: GardenViewEvent): GardenViewState {
  switch (event.type) {
    case 'selected':
      return selected(state, event);
    case 'bedShown':
      return shown(state, event.id, event.advice);
    case 'bedRemoved':
      return { ...state, selectedId: null, resizingId: null, panel: null, editingBedId: null };
    case 'bedRestored':
      return { ...state, selectedId: event.id, resizingId: null };
    case 'bedAdded':
      return { ...state, selectedId: event.id, resizingId: event.id, panel: null };
    case 'composterAdded':
      return { ...state, selectedId: event.id, panel: 'composter' };
    case 'historyStepped':
      return selected(
        { ...state, resizingId: null },
        { type: 'selected', id: null, target: undefined, openDetails: false },
      );
    case 'resizeRefused':
      return sameMessage(state.resizeError, event.message) ? state : { ...state, resizeError: event.message };
    case 'hidden':
      return { ...state, resizingId: null };
    default:
      return toolChanged(state, event);
  }
}

// The panels, the draft history, Resize, Pan and a paste.
function toolChanged(state: GardenViewState, event: GardenViewEvent): GardenViewState {
  switch (event.type) {
    case 'bedClosed':
      return {
        ...state,
        editingBedId: null,
        panel: state.adviceOrigin ? 'advice' : state.panel,
        adviceOrigin: undefined,
      };
    case 'panelToggled':
      return toggledPanel(state, event.panel);
    case 'panelClosed':
      return { ...state, panel: null };
    case 'resizeToggled': {
      const resizingId = state.resizingId === state.selectedId ? null : state.selectedId;
      return { ...state, historyOpen: false, panel: null, panning: false, resizingId };
    }
    case 'historyToggled':
      return state.historyOpen
        ? { ...state, historyOpen: false }
        : { ...state, historyOpen: true, panel: null, resizingId: null };
    case 'historyClosed':
      return { ...state, historyOpen: false };
    case 'panToggled':
      return { ...state, panning: !state.panning, resizingId: null };
    case 'pasted':
      return { ...state, historyOpen: false, panel: null };
    default:
      return state;
  }
}

// A new selection ends a resize, and closes the panels that belong to another selection: the bed
// summary once it is not a bed, the garden summary and the add panels once something is selected,
// and a composter's panel for anything else. A composter chosen on the canvas opens its panel.
function selected(state: GardenViewState, event: Extract<GardenViewEvent, { type: 'selected' }>): GardenViewState {
  const { id, target, openDetails } = event;
  const other = id !== state.selectedId;
  const { panel } = state;
  const closes =
    (panel === 'bed-summary' && target !== 'bed') ||
    (!!id && (panel === 'summary' || panel === 'add-bed' || panel === 'add-composter')) ||
    (other && panel === 'composter');
  const next = {
    ...state,
    selectedId: id,
    resizingId: other ? null : state.resizingId,
    panel: closes ? null : panel,
  };
  return openDetails && id && target === 'composter' ? { ...next, historyOpen: false, panel: 'composter' } : next;
}

// A bed opened in its editor, with the advice it was opened for, which the advice panel keeps.
function shown(state: GardenViewState, id: string, advice: AdviceOrigin | undefined): GardenViewState {
  return {
    ...state,
    adviceOrigin: advice,
    adviceSelection: advice ? { bedId: id, ...advice } : state.adviceSelection,
    resizingId: null,
    selectedId: id,
    panel: null,
    editingBedId: id,
  };
}

// A panel opened, or closed when it is the one open: it closes the history and ends a resize.
// Advice starts a new selection; adding drops the selection and stops panning.
function toggledPanel(state: GardenViewState, panel: GardenPanel): GardenViewState {
  const adding = panel === 'add-bed' || panel === 'add-composter';
  return {
    ...state,
    historyOpen: false,
    resizingId: null,
    adviceSelection: panel === 'advice' ? undefined : state.adviceSelection,
    selectedId: adding ? null : state.selectedId,
    panning: adding ? false : state.panning,
    panel: state.panel === panel ? null : panel,
  };
}

// Whether two views show the same.
function sameView(a: GardenViewState, b: GardenViewState): boolean {
  return viewKeys.every((key) => a[key] === b[key]);
}
