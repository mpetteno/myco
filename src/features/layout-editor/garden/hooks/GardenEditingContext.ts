/*
 * What may be changed on a garden drawing, and who hears of it. A screen that edits the garden
 * places this around the drawing once; the drawing reads it. A drawing with nothing around it
 * is read-only: it shows the garden and selects.
 */

import { createContext, useContext } from 'react';

import type { PointCm, RectCm } from '@/domain/layout/geometry';
import type { Message } from '@/shared/i18n/i18n';

/** The switches of a garden drawing that can be changed, and what it reports. */
export type GardenEditing = {
  /** Nothing is moved or resized. A bed still opens, or a composter still moves, where the next two say so. */
  readonly readOnly?: boolean;
  readonly allowReadOnlyOpen?: boolean;
  readonly allowReadOnlyComposterMove?: boolean;
  readonly showDimensions?: boolean;
  /** Whether the selected bed shows its resize handles. */
  readonly resizing?: boolean;
  /** The one bed a correction may move, resize or open. */
  readonly correctionBedId?: string;
  readonly onMoveBed?: (bedId: string, position: PointCm) => void;
  readonly onResizeBed?: (bedId: string, bounds: RectCm) => void;
  readonly onResizeBlocked?: (message: Message | null) => void;
  readonly onMoveComposter?: (id: string, position: PointCm) => void;
  readonly onEditBed?: (id: string) => void;
};

const readOnly: GardenEditing = { readOnly: true };

export const GardenEditingContext = createContext<GardenEditing>(readOnly);

/** What may be changed on the drawing that asks. */
export function useGardenEditing(): GardenEditing {
  return useContext(GardenEditingContext);
}
