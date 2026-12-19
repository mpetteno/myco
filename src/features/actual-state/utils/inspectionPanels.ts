/*
 * The panels of the Actual state page, as one reducer: the side panel or sheet that is open,
 * the selected bed or composter, the camera, the seedbed crop, and the tool and note area of the
 * inspected bed. Each change is a named event. Another inspection starts the panels afresh
 * (`sceneChanged`), and another bed its tool (`bedChanged`); the page sends both while drawing.
 */

import type { NoteTarget } from '@/domain/notes/noteModel';
import type { CameraCommand } from '@/features/layout-editor/camera/utils/planCamera';

/** The side panel or sheet the page shows. */
export type InspectionPanel = 'summary' | 'settings' | 'more' | 'composter' | 'add-composter' | 'edit-composter';

/** What an inspected bed shows beside it: its summary or the picked area. */
export type BedTool = 'summary' | 'area';

/** The page's panels, its selection and the tool of the bed in view. */
export type InspectionPanels = {
  readonly panel: InspectionPanel | undefined;
  /** The selected bed or composter of the garden. */
  readonly selected: string | null;
  readonly seedbedCrop: string | undefined;
  /** Why the last removal of a composter was refused. */
  readonly removeError: string | null;
  readonly command: CameraCommand | undefined;
  readonly panning: boolean;
  /** The id a composter being added will get. */
  readonly newComposterId: string | null;
  /** The tool of the bed `key` names, and whether its panel is open. */
  readonly bedTool: { readonly key: string; readonly tool: BedTool; readonly open: boolean } | undefined;
  /** The area of the bed `key` names that a new note is about. */
  readonly noteArea: { readonly key: string; readonly target: NoteTarget } | undefined;
};

export type InspectionPanelsEvent =
  | { readonly type: 'sceneChanged'; readonly directComposterId: string | undefined }
  | { readonly type: 'bedChanged' }
  | {
      readonly type: 'objectSelected';
      readonly id: string | null;
      readonly activate: boolean;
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
  | { readonly type: 'removeAnswered'; readonly error: string | null }
  | { readonly type: 'seedbedCropChosen'; readonly key: string | undefined }
  | { readonly type: 'panToggled' }
  | { readonly type: 'cameraMoved'; readonly action: CameraCommand['action'] }
  | { readonly type: 'bedToolShown'; readonly key: string; readonly tool: BedTool; readonly open: boolean }
  | { readonly type: 'bedToolCleared' }
  | { readonly type: 'noteAreaChosen'; readonly key: string; readonly target: NoteTarget | undefined };

const composterPanels: ReadonlySet<InspectionPanel | undefined> = new Set([
  'composter',
  'edit-composter',
  'add-composter',
]);

/** The panels of a page that opens now; a composter opened from the phone recap opens with its panel. */
export function inspectionPanelsStart(directComposterId: string | undefined): InspectionPanels {
  return {
    ...freshScene(directComposterId),
    newComposterId: null,
    bedTool: undefined,
    noteArea: undefined,
  };
}

export function inspectionPanelsReducer(state: InspectionPanels, event: InspectionPanelsEvent): InspectionPanels {
  switch (event.type) {
    case 'sceneChanged':
      return { ...state, ...freshScene(event.directComposterId) };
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
        removeError: null,
        panel: 'add-composter',
      };
    case 'composterEditStarted':
      return { ...state, removeError: null, panel: 'edit-composter' };
    case 'editorClosed':
      return { ...state, panel: event.editing ? 'composter' : undefined };
    case 'removeAnswered':
      return { ...state, removeError: event.error };
    case 'seedbedCropChosen':
      return { ...state, seedbedCrop: event.key };
    case 'panToggled':
      return { ...state, panning: !state.panning };
    case 'cameraMoved':
      return { ...state, command: cameraCommand(state, event.action) };
    case 'bedToolShown':
      return { ...state, bedTool: { key: event.key, tool: event.tool, open: event.open } };
    case 'bedToolCleared':
      return { ...state, bedTool: undefined };
    case 'noteAreaChosen':
      return { ...state, noteArea: event.target ? { key: event.key, target: event.target } : undefined };
  }
}

// A camera move aims at the selection, with the next revision so the same move runs again.
function cameraCommand(state: InspectionPanels, action: CameraCommand['action']): CameraCommand {
  return { action, targetId: state.selected ?? undefined, revision: (state.command?.revision ?? 0) + 1 };
}

// What another inspection starts afresh: all but the bed's tool and the new composter's id.
function freshScene(directComposterId: string | undefined) {
  return {
    panel: directComposterId ? ('composter' as const) : undefined,
    selected: directComposterId ?? null,
    seedbedCrop: undefined,
    removeError: null,
    command: undefined,
    panning: false,
  };
}

// An activated composter opens its panel; another selection closes a composter's. The garden
// summary closes when a selection starts or ends, as it then summarises something else.
function panelAfterSelection(
  state: InspectionPanels,
  { id, activate, opensComposter }: Extract<InspectionPanelsEvent, { type: 'objectSelected' }>,
): InspectionPanel | undefined {
  let panel = state.panel;
  if (activate && id && opensComposter) panel = 'composter';
  else if (composterPanels.has(state.panel)) panel = undefined;
  if (Boolean(id) !== Boolean(state.selected) && state.panel === 'summary') panel = undefined;
  return panel;
}
