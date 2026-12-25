/*
 * What the garden editor lets its drawing change: beds move and resize, composters move while
 * the recorded garden is corrected as a whole, and a bed opens. A correction of one bed changes
 * that bed alone. A garden changed elsewhere is read-only until Reload, but its beds still open.
 */

import type { GardenEditing } from '@/features/layout-editor/garden/hooks/GardenEditingContext';
import type { GardenEditorFlags, GardenViewActions } from '@/features/layout-editor/garden/types/gardenEditor';
import type { GardenLayout } from '@/features/layout-editor/garden/types/gardenLayout';

import type { GardenViewEvent } from './gardenView';

type DrawingScope = {
  readonly layout: GardenLayout;
  readonly send: (event: GardenViewEvent) => void;
  readonly viewActions: GardenViewActions;
  readonly flags: GardenEditorFlags;
  readonly correctionBedId: string | undefined;
  readonly locked: boolean;
  /** Whether the selected bed is being resized. */
  readonly resizing: boolean;
};

/** The switches and reports of the editor's drawing, for the editor as it stands. */
export function editorDrawing({
  layout,
  send,
  viewActions,
  flags,
  correctionBedId,
  locked,
  resizing,
}: DrawingScope): GardenEditing {
  const inScope = (id: string) => !correctionBedId || correctionBedId === id;
  return {
    showDimensions: true,
    resizing: resizing && !locked,
    correctionBedId,
    readOnly: locked,
    allowReadOnlyOpen: true,
    onMoveBed: (id, position) => {
      if (inScope(id)) layout.moveBed(id, position);
    },
    onMoveComposter: flags.canEditComposters ? layout.moveComposter : undefined,
    onResizeBed: (id, bounds) => {
      if (inScope(id)) layout.resizeBed(id, bounds);
    },
    onResizeBlocked: (message) => send({ type: 'resizeRefused', message }),
    onEditBed: viewActions.editBed,
  };
}
