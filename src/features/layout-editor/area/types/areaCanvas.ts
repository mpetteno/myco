/*
 * The groups of settings a bed's area drawing takes: what is selected, what it reports, how the
 * camera moves and what may be edited.
 */

import type { BedBounds } from '@/domain/layout/bed';
import type { CameraCommand } from '@/features/layout-editor/camera/utils/planCamera';

/** An area opened from the drawing, and whether its planting or its mulch is meant. */
export type AreaFocus = { kind: 'planting' | 'mulch'; id: string };

/** Which area is selected, and who hears a new selection. */
export type AreaCanvasSelection = {
  readonly selectedId: string | null;
  readonly onSelect: (id: string | null, options?: { activate?: boolean }) => void;
  /** Arrow keys move between areas even when the drawing is read-only. */
  readonly keyboard?: boolean;
};

/** What the drawing reports: a moved or resized area, and an area opened with a double tap. */
export type AreaCanvasHandlers = {
  readonly onBounds: (id: string, bounds: BedBounds) => void;
  readonly onOpenArea?: (focus: AreaFocus) => void;
};

/** The last camera button pressed, and whether a drag pans the view instead of editing. */
export type AreaCanvasCamera = {
  readonly command?: CameraCommand;
  readonly panning?: boolean;
};

/** Whether areas can be changed at all, and whether their resize handles show. */
export type AreaCanvasMode = {
  readonly readOnly?: boolean;
  readonly resizing?: boolean;
};
