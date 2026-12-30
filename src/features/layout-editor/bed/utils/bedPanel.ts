/*
 * The bed editor's side panel, as one reducer of named events: the tool it shows (the summary, the
 * bed's settings, the selected area's fields, mulch, turns or a clearing for several areas, empty places to plant again, or advice), whether it is open, closed or follows
 * the screen width. Everything the page reads from it comes from bedPanelView. A deselection leaves an area's fields for the summary, so the arrow keys to
 * another area never bring them back. An event that changes nothing gives the same panel back.
 * See docs/areas.md, "Editor".
 */

import { isOneOf } from '@/shared/types/isOneOf';

/** The tools that take something off several areas: their plants, or their mulch. */
export const clearingTools = ['clearPlants', 'clearMulch'] as const;

export type ClearingTool = (typeof clearingTools)[number];

const choosingTools = ['mulch', 'turns', ...clearingTools, 'replant'] as const;

/**
 * What is chosen on the drawing: several areas, to mulch them, to plant them in turns or to clear
 * them, or empty places, to plant them again.
 */
export type ChoosingTool = (typeof choosingTools)[number];

const toolbarTools = ['summary', 'suggestions'] as const;

/** A tool the toolbar opens: the summary, or the advice. */
export type ToolbarTool = (typeof toolbarTools)[number];

const bedEditorTools = ['area', ...choosingTools, 'bed', ...toolbarTools] as const;

/** A tool of the bed editor's inspector. */
export type BedEditorTool = (typeof bedEditorTools)[number];

const panelShowings = ['open', 'closed', 'width'] as const;

/** The side panel: its tool, and whether it shows. */
export type BedPanel = {
  readonly tool: BedEditorTool;
  /** `width`: open on a wide screen, closed on a narrow one, until the person opens or closes it. */
  readonly shown: (typeof panelShowings)[number];
};

/** What the panel depends on outside itself. */
export type BedPanelScreen = {
  readonly wide: boolean;
  readonly phoneLayout: boolean;
  /** Whether an area is selected. */
  readonly selected: boolean;
};

/** One thing the person did to the panel. */
export type BedPanelEvent =
  | { readonly type: 'toolPressed'; readonly tool: BedEditorTool; readonly screen: BedPanelScreen }
  // An area chosen on the canvas; `openDetails` opens its fields.
  | { readonly type: 'areaSelected'; readonly openDetails: boolean; readonly screen: BedPanelScreen }
  | { readonly type: 'deselected' }
  // Several areas are chosen on the drawing for a tool: a phone shows the drawing first.
  | { readonly type: 'choosingStarted'; readonly tool: ChoosingTool; readonly screen: BedPanelScreen }
  // The fields of the selected area, wherever they were closed.
  | { readonly type: 'fieldsOpened' }
  | { readonly type: 'backToBed' }
  | { readonly type: 'closed'; readonly screen: BedPanelScreen };

/** What the page reads from the panel. */
export type BedPanelView = {
  /** The tool shown: an area's fields need a selected area, and show the summary without one. */
  readonly tool: BedEditorTool;
  readonly inspectorOpen: boolean;
  /** The inspector's own open state: undefined follows the screen width. */
  readonly open: boolean | undefined;
  readonly adviceOpen: boolean;
  /** Whether the selected area's fields are on the screen. */
  readonly fieldsShown: boolean;
  /** Whether a phone shows the selected area's fields in place of the bed. */
  readonly editingArea: boolean;
  readonly settingsOpen: boolean;
  /** What the drawing chooses several areas for, with or without the panel on the screen, or null. */
  readonly choosing: ChoosingTool | null;
  /** Whether choosing an area on the drawing opens its fields: not on a phone. */
  readonly choosingOpensFields: boolean;
  /** Whether the toolbar offers Edit area: on a phone, while the area's fields are not what shows. */
  readonly editAreaShown: boolean;
  /** The toolbar's tool pressed, or none while the panel is closed. */
  readonly pressedTool: BedEditorTool | null;
};

/** Opened for advice, the panel starts open on the crop ideas; otherwise on the summary. */
export function startBedPanel(openedForAdvice: boolean): BedPanel {
  return openedForAdvice ? { tool: 'suggestions', shown: 'open' } : { tool: 'summary', shown: 'width' };
}

/** The panel after one event. */
export function bedPanelReducer(panel: BedPanel, event: BedPanelEvent): BedPanel {
  const next = changed(panel, event);
  return next.tool === panel.tool && next.shown === panel.shown ? panel : next;
}

/** What the page shows of the panel on this screen. */
export function bedPanelView(panel: BedPanel, screen: BedPanelScreen): BedPanelView {
  const { wide, phoneLayout, selected } = screen;
  const tool = panel.tool === 'area' && !selected ? 'summary' : panel.tool;
  const inspectorOpen = panel.shown === 'width' ? wide : panel.shown === 'open';
  const adviceOpen = inspectorOpen && tool === 'suggestions';
  const fieldsShown = inspectorOpen && tool === 'area';
  const editingArea = phoneLayout && fieldsShown;
  return {
    tool,
    inspectorOpen,
    open: panel.shown === 'width' ? undefined : panel.shown === 'open',
    adviceOpen,
    fieldsShown,
    editingArea,
    settingsOpen: inspectorOpen && tool === 'bed',
    choosing: choosingTool(tool),
    choosingOpensFields: !phoneLayout,
    editAreaShown: selected && !choosingTool(tool) && phoneLayout && !editingArea,
    pressedTool: inspectorOpen ? tool : null,
  };
}

// The panel after one event, before an unchanged one is given back.
function changed(panel: BedPanel, event: BedPanelEvent): BedPanel {
  switch (event.type) {
    case 'toolPressed': {
      const view = bedPanelView(panel, event.screen);
      const again = view.tool === event.tool && view.inspectorOpen;
      return { ...panel, tool: event.tool, shown: again ? 'closed' : 'open' };
    }
    case 'areaSelected': {
      if (choosingTool(panel.tool) && !event.openDetails) return { ...panel, tool: 'summary', shown: 'width' };
      if (!event.openDetails || !bedPanelView(panel, event.screen).choosingOpensFields) return panel;
      return { ...panel, tool: 'area', shown: 'open' };
    }
    case 'deselected':
      return panel.tool === 'area' || choosingTool(panel.tool) ? { ...panel, tool: 'summary', shown: 'width' } : panel;
    case 'choosingStarted':
      return { ...panel, tool: event.tool, shown: event.screen.phoneLayout ? 'closed' : 'open' };
    case 'fieldsOpened':
      return { ...panel, tool: 'area', shown: 'open' };
    case 'backToBed':
      return { ...panel, tool: 'summary', shown: 'closed' };
    case 'closed':
      return leavesTool(bedPanelView(panel, event.screen), event.screen)
        ? { ...panel, tool: 'summary', shown: 'closed' }
        : { ...panel, shown: 'closed' };
  }
}

// Whether closing the panel leaves its tool: on a phone, where the drawing is under the panel, the
// areas chosen together stay chosen.
const leavesTool = ({ tool, choosing }: BedPanelView, { phoneLayout }: BedPanelScreen): boolean =>
  phoneLayout ? tool === 'area' : choosing !== null;

const choosingTool = (tool: BedEditorTool): ChoosingTool | null => (isOneOf(choosingTools, tool) ? tool : null);
