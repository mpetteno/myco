/*
 * The bed editor's side panel, as one reducer of named events: the tool it shows (the summary, the
 * bed's settings, the selected area's fields or advice), whether it is open, closed or follows
 * the screen width, and the advice view. Everything the page reads from it comes from
 * bedPanelView, the advice view too. A deselection leaves an area's fields for the summary, so the arrow keys to
 * another area never bring them back. An event that changes nothing gives the same panel back.
 * See docs/areas.md, "Editor".
 */

import type { AdviceView } from '@/features/advice/utils/adviceViews';

/** A tool of the bed editor's inspector. */
export type BedEditorTool = 'area' | 'bed' | 'summary' | 'suggestions';

/** The side panel: its tool, whether it shows, and the advice view. */
export type BedPanel = {
  readonly tool: BedEditorTool;
  /** `width`: open on a wide screen, closed on a narrow one, until the person opens or closes it. */
  readonly shown: 'open' | 'closed' | 'width';
  readonly adviceView: AdviceView;
};

/** What the panel depends on outside itself. */
export type BedPanelScreen = {
  readonly wide: boolean;
  readonly phoneLayout: boolean;
  /** Whether the draft history covers the inspector. */
  readonly historyOpen: boolean;
  /** Whether an area is selected. */
  readonly selected: boolean;
};

/** One thing the person did to the panel. */
export type BedPanelEvent =
  | { readonly type: 'toolPressed'; readonly tool: BedEditorTool; readonly screen: BedPanelScreen }
  // An area chosen on the canvas; `openDetails` opens its fields.
  | { readonly type: 'areaSelected'; readonly openDetails: boolean; readonly screen: BedPanelScreen }
  | { readonly type: 'deselected' }
  // The fields of the selected area, wherever they were closed.
  | { readonly type: 'fieldsOpened' }
  | { readonly type: 'backToBed' }
  | { readonly type: 'closed'; readonly screen: BedPanelScreen }
  | { readonly type: 'adviceViewChosen'; readonly view: AdviceView };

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
  /** Whether choosing an area opens its fields: not on a phone, nor beside advice or the draft history. */
  readonly choosingOpensFields: boolean;
  /** Whether the toolbar offers Edit area: the area's fields are not what shows. */
  readonly editAreaShown: boolean;
  /** The toolbar's tool pressed, or none while the panel is closed or covered. */
  readonly pressedTool: BedEditorTool | null;
  readonly adviceView: AdviceView;
};

/** Opened for advice, the panel starts open on the crop ideas; otherwise on the summary. */
export function startBedPanel(openedForAdvice: boolean): BedPanel {
  return openedForAdvice
    ? { tool: 'suggestions', shown: 'open', adviceView: 'cropIdeas' }
    : { tool: 'summary', shown: 'width', adviceView: 'upcoming' };
}

/** The panel after one event. */
export function bedPanelReducer(panel: BedPanel, event: BedPanelEvent): BedPanel {
  const next = changed(panel, event);
  return next.tool === panel.tool && next.shown === panel.shown && next.adviceView === panel.adviceView ? panel : next;
}

/** What the page shows of the panel on this screen. */
export function bedPanelView(panel: BedPanel, screen: BedPanelScreen): BedPanelView {
  const { wide, phoneLayout, historyOpen, selected } = screen;
  const tool = panel.tool === 'area' && !selected ? 'summary' : panel.tool;
  const inspectorOpen = panel.shown === 'width' ? wide : panel.shown === 'open';
  const shown = inspectorOpen && !historyOpen;
  const adviceOpen = shown && tool === 'suggestions';
  const fieldsShown = shown && tool === 'area';
  const editingArea = phoneLayout && fieldsShown;
  return {
    tool,
    inspectorOpen,
    open: panel.shown === 'width' ? undefined : panel.shown === 'open',
    adviceOpen,
    fieldsShown,
    editingArea,
    settingsOpen: shown && tool === 'bed',
    choosingOpensFields: !phoneLayout && !historyOpen && !adviceOpen,
    editAreaShown: selected && ((phoneLayout && !editingArea) || adviceOpen || historyOpen),
    pressedTool: shown ? tool : null,
    adviceView: panel.adviceView,
  };
}

// The panel after one event, before an unchanged one is given back.
function changed(panel: BedPanel, event: BedPanelEvent): BedPanel {
  switch (event.type) {
    case 'toolPressed': {
      const view = bedPanelView(panel, event.screen);
      const again = !event.screen.historyOpen && view.tool === event.tool && view.inspectorOpen;
      return { ...panel, tool: event.tool, shown: again ? 'closed' : 'open' };
    }
    case 'areaSelected': {
      if (!event.openDetails || !bedPanelView(panel, event.screen).choosingOpensFields) return panel;
      return { ...panel, tool: 'area', shown: 'open' };
    }
    case 'deselected':
      return panel.tool === 'area' ? { ...panel, tool: 'summary', shown: 'width' } : panel;
    case 'fieldsOpened':
      return { ...panel, tool: 'area', shown: 'open' };
    case 'backToBed':
      return { ...panel, tool: 'summary', shown: 'closed' };
    case 'closed':
      return event.screen.phoneLayout && bedPanelView(panel, event.screen).tool === 'area'
        ? { ...panel, tool: 'summary', shown: 'closed' }
        : { ...panel, shown: 'closed' };
    case 'adviceViewChosen':
      return { ...panel, adviceView: event.view };
  }
}
