/*
 * The panels of the Actual state page, as one reducer: the side panel or sheet that is open,
 * the selected bed or composter, whether the garden's canvas pans, the seedbed crop, and the
 * tool and note area of the bed shown; the camera's moves go through the page's handle.
 * Each change is a named event. Another state shown starts the panels afresh (`shownStateChanged`),
 * and another bed its tool (`bedChanged`); the page sends both while drawing.
 */

import type { NoteTarget } from '@/domain/notes/notes';

/** The side panel or sheet the page shows. */
export type ActualStatePanel = 'summary' | 'settings' | 'more' | 'composter' | 'add-composter' | 'edit-composter';

/** What a bed shown shows beside it: its summary or the picked area. */
export type BedTool = 'summary' | 'area';

/** The page's panels, its selection and the tool of the bed in view. */
export type ActualStatePanels = {
  readonly panel: ActualStatePanel | undefined;
  /** The selected bed or composter of the garden. */
  readonly selected: string | null;
  readonly seedbedCrop: string | undefined;
  /** The selected composter was just saved, which the page says until the next step. */
  readonly composterSaved: boolean;
  /** A drag on the garden's canvas pans the view. */
  readonly panning: boolean;
  /** The id a composter being added will get. */
  readonly newComposterId: string | null;
  /** The tool of the bed `key` names, and whether its panel is open. */
  readonly bedTool: { readonly key: string; readonly tool: BedTool; readonly open: boolean } | undefined;
  /** The area of the bed `key` names that a new note is about. */
  readonly noteArea: { readonly key: string; readonly target: NoteTarget } | undefined;
};

export type ActualStatePanelsEvent =
  | {
      readonly type: 'shownStateChanged';
      readonly directComposterId: string | undefined;
      /** The composter saved with the record shown now. */
      readonly savedComposterId?: string;
    }
  | { readonly type: 'bedChanged' }
  | {
      readonly type: 'objectSelected';
      readonly id: string | null;
      readonly openDetails: boolean;
      /** The activated object is a composter whose panel may open now. */
      readonly opensComposter: boolean;
    }
  | { readonly type: 'summaryToggled' }
  | { readonly type: 'settingsToggled' }
  | { readonly type: 'moreOpened' }
  | { readonly type: 'panelClosed' }
  | { readonly type: 'composterStarted'; readonly id: string }
  | { readonly type: 'composterEditStarted' }
  | { readonly type: 'editorClosed'; readonly editing: boolean }
  | { readonly type: 'seedbedCropChosen'; readonly key: string | undefined }
  | { readonly type: 'panToggled' }
  | { readonly type: 'bedToolShown'; readonly key: string; readonly tool: BedTool; readonly open: boolean }
  | { readonly type: 'bedToolCleared' }
  | { readonly type: 'noteAreaChosen'; readonly key: string; readonly target: NoteTarget | undefined };

const composterPanels: ReadonlySet<ActualStatePanel | undefined> = new Set([
  'composter',
  'edit-composter',
  'add-composter',
]);

/** The panels of a page that opens now; a composter opened from the phone recap opens with its panel. */
export function actualStatePanelsStart(directComposterId: string | undefined): ActualStatePanels {
  return {
    ...freshScene(directComposterId),
    newComposterId: null,
    bedTool: undefined,
    noteArea: undefined,
  };
}

export function actualStatePanelsReducer(before: ActualStatePanels, event: ActualStatePanelsEvent): ActualStatePanels {
  // The bed's tool starts afresh with the record a composter was saved in; any other step is the person's.
  const state = event.type === 'bedChanged' ? before : { ...before, composterSaved: false };
  switch (event.type) {
    case 'shownStateChanged':
      return { ...state, ...freshScene(event.directComposterId, event.savedComposterId) };
    case 'bedChanged':
      return { ...state, bedTool: undefined, noteArea: undefined };
    case 'objectSelected':
      return { ...state, panel: panelAfterSelection(state, event), selected: event.id };
    case 'summaryToggled':
      return { ...state, panel: state.panel === 'summary' ? undefined : 'summary' };
    case 'settingsToggled':
      return { ...state, panel: state.panel === 'settings' ? undefined : 'settings' };
    case 'moreOpened':
      return { ...state, panel: 'more' };
    case 'panelClosed':
      return { ...state, panel: undefined };
    case 'composterStarted':
      return {
        ...state,
        newComposterId: event.id,
        selected: null,
        panning: false,
        panel: 'add-composter',
      };
    case 'composterEditStarted':
      return { ...state, panel: 'edit-composter' };
    case 'editorClosed':
      return { ...state, panel: event.editing ? 'composter' : undefined };
    case 'seedbedCropChosen':
      return { ...state, seedbedCrop: event.key };
    case 'panToggled':
      return { ...state, panning: !state.panning };
    case 'bedToolShown':
      return { ...state, bedTool: { key: event.key, tool: event.tool, open: event.open } };
    case 'bedToolCleared':
      return { ...state, bedTool: undefined };
    case 'noteAreaChosen':
      return { ...state, noteArea: event.target ? { key: event.key, target: event.target } : undefined };
  }
}

// What another state shown starts afresh: all but the bed's tool and the new composter's id.
function freshScene(directComposterId: string | undefined, savedComposterId?: string) {
  return {
    panel: directComposterId ? ('composter' as const) : undefined,
    selected: directComposterId ?? savedComposterId ?? null,
    seedbedCrop: undefined,
    composterSaved: savedComposterId !== undefined,
    panning: false,
  };
}

// An activated composter opens its panel; another selection closes a composter's. The garden
// summary closes when a selection starts or ends, as it then summarises something else.
function panelAfterSelection(
  state: ActualStatePanels,
  { id, openDetails, opensComposter }: Extract<ActualStatePanelsEvent, { type: 'objectSelected' }>,
): ActualStatePanel | undefined {
  let panel = state.panel;
  if (openDetails && id && opensComposter) panel = 'composter';
  else if (composterPanels.has(state.panel)) panel = undefined;
  if (Boolean(id) !== Boolean(state.selected) && state.panel === 'summary') panel = undefined;
  return panel;
}
