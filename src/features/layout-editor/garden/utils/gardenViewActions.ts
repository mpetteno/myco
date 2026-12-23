/*
 * The garden editor's actions that change the layout as well as the view, or read it to name
 * the event: selecting (a bed or a composter), opening a bed, Undo and Redo, removing a bed and
 * taking the removal back; and those that close a panel or put another in its place, which ask
 * about its changed form first. Every other control sends its event to the view itself. A
 * correction limited to one bed opens and removes no other.
 */

import { flushSync } from 'react-dom';

import type { GardenViewActions } from '@/features/layout-editor/garden/types/gardenEditor';
import type { GardenLayout } from '@/features/layout-editor/garden/types/gardenLayout';
import type { GardenViewEvent, SelectionTarget } from '@/features/layout-editor/garden/utils/gardenView';

/** What the actions change. */
export type ViewActionScope = {
  readonly send: (event: GardenViewEvent) => void;
  readonly layout: GardenLayout;
  readonly correctionBedId: string | undefined;
  /**
   * Runs `action`, which sends `event`, after asking about a changed form of a panel the event
   * closes or replaces.
   */
  readonly leaveForms: (event: GardenViewEvent, action: () => void) => void;
  /** Told once a bed was removed and the garden is drawn without it, with its id. */
  readonly onBedRemoved: (id: string) => void;
};

/** Every action of the editor's controls that the view alone cannot take, for this render. */
export function gardenViewActions({
  send,
  layout,
  correctionBedId,
  leaveForms,
  onBedRemoved,
}: ViewActionScope): GardenViewActions {
  const askThen = (event: GardenViewEvent, change: () => void) =>
    leaveForms(event, () => {
      send(event);
      change();
    });
  const ask = (event: GardenViewEvent) => leaveForms(event, () => send(event));
  const isBed = (id: string) => layout.beds.some((bed) => bed.id === id);
  function target(id: string | null): SelectionTarget {
    if (id === null) return undefined;
    if (isBed(id)) return 'bed';
    return layout.composters?.some((composter) => composter.id === id) ? 'composter' : undefined;
  }
  return {
    select: (id, { openDetails } = { openDetails: false }) =>
      ask({ type: 'selected', id, target: target(id), openDetails }),
    editBed: (id) => {
      if (!correctionBedId || correctionBedId === id) ask({ type: 'bedShown', id });
    },
    undo: () => askThen({ type: 'historyStepped' }, layout.undo),
    redo: () => askThen({ type: 'historyStepped' }, layout.redo),
    togglePanel: (panel) => ask({ type: 'panelToggled', panel }),
    toggleHistory: () => ask({ type: 'historyToggled' }),
    toggleResize: () => ask({ type: 'resizeToggled' }),
    pasteWith: (paste) => askThen({ type: 'pasted' }, paste),
    removeBed: (id) => {
      if (correctionBedId || !isBed(id)) return;
      // Drawn at once: the control pressed goes with the bed, and the focus with it.
      flushSync(() => {
        layout.deleteBed(id);
        send({ type: 'bedRemoved' });
      });
      onBedRemoved(id);
    },
    restoreBed: (id) => {
      layout.undo();
      send({ type: 'bedRestored', id });
    },
  };
}
