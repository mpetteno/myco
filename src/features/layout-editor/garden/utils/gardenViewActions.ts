/*
 * The garden editor's actions that change the layout as well as the view, or read it to name
 * the event: selecting (a bed or a composter), opening a bed, Undo and Redo, removing a bed and
 * taking the removal back. Every other control sends its event to the view itself. A correction
 * limited to one bed opens and removes no other.
 */

import type { GardenViewActions } from '@/features/layout-editor/garden/types/gardenEditor';
import type { GardenLayout } from '@/features/layout-editor/garden/types/gardenLayout';
import type { GardenViewEvent, SelectionTarget } from '@/features/layout-editor/garden/utils/gardenView';

/** What the actions change. */
export type ViewActionScope = {
  readonly send: (event: GardenViewEvent) => void;
  readonly layout: GardenLayout;
  readonly correctionBedId: string | undefined;
  /** Told once a bed was removed, with its id. */
  readonly onBedRemoved: (id: string) => void;
};

/** Every action of the editor's controls that the view alone cannot take, for this render. */
export function gardenViewActions({ send, layout, correctionBedId, onBedRemoved }: ViewActionScope): GardenViewActions {
  const isBed = (id: string) => layout.beds.some((bed) => bed.id === id);
  function target(id: string | null): SelectionTarget {
    if (id === null) return undefined;
    if (isBed(id)) return 'bed';
    return layout.composters?.some((composter) => composter.id === id) ? 'composter' : undefined;
  }
  return {
    select: (id, { openDetails } = { openDetails: false }) =>
      send({ type: 'selected', id, target: target(id), openDetails }),
    editBed: (id) => {
      if (!correctionBedId || correctionBedId === id) send({ type: 'bedShown', id });
    },
    undo: () => {
      layout.undo();
      send({ type: 'historyStepped' });
    },
    redo: () => {
      layout.redo();
      send({ type: 'historyStepped' });
    },
    removeBed: (id) => {
      if (correctionBedId || !isBed(id)) return;
      layout.deleteBed(id);
      send({ type: 'bedRemoved' });
      onBedRemoved(id);
    },
    restoreBed: (id) => {
      layout.undo();
      send({ type: 'bedRestored', id });
    },
  };
}
