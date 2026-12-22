/*
 * The prop groups of the bed drawing on a plan canvas: what it is drawn in, which bed is chosen,
 * what may change and what the beds must keep clear of.
 */

import type { ReactNode } from 'react';

import type { Bed, BedBounds, LayoutFootprint } from '@/domain/layout/bed';
import type { BedPosition } from '@/domain/layout/bedMovement';
import type { GardenDimensions } from '@/domain/layout/garden';
import type { Message } from '@/shared/i18n/i18n';

/** Where the beds are drawn: the space they sit in, the scale, the theme and the view's turn. */
export type BedScene = {
  readonly garden: GardenDimensions;
  readonly pixelsPerCm: number;
  readonly dark: boolean;
  readonly viewRotationDeg: 0 | 90;
};

/** Which bed is chosen, and what choosing, opening or previewing one reports. */
export type BedSelection = {
  readonly selectedId: string | null;
  readonly onSelect: (id: string | null, activate: boolean) => void;
  readonly onOpen?: (id: string) => void;
  /** Lets a double click open a bed that cannot be edited. */
  readonly allowReadOnlyOpen?: boolean;
  readonly onPreview?: (bed: Bed | null) => void;
};

/** What may change, and how a move or resize is reported. */
export type BedEdits = {
  readonly onMove: (id: string, position: BedPosition) => void;
  readonly onResize: (id: string, bounds: BedBounds) => void;
  readonly readOnly?: boolean;
  /** Only this bed can be moved or resized; the others are drawn read-only. */
  readonly editableBedId?: string;
  readonly resizeEnabled?: boolean;
  readonly canResize?: (bed: Bed) => boolean;
  /**
   * The beds with the change the parent hears of applied, when it works them out (an area pushes
   * its neighbours). The drawing draws them only while one of its handles is held; without them
   * the resized bed alone changes.
   */
  readonly resized?: readonly Bed[] | null;
  readonly onResizeBlocked?: (message: Message | null) => void;
};

/** What a moved or resized bed keeps clear of: moves default to the drawn beds, resizes to the move obstacles. */
export type BedObstacles = {
  readonly move?: readonly LayoutFootprint[];
  readonly resize?: readonly LayoutFootprint[];
};

/** Drawing laid over the beds: on the surface under the guides, and as content above the labels. */
export type BedOverlays = {
  readonly surface?: ReactNode;
  readonly content?: ReactNode;
};

/** Which aids are drawn with the beds. */
export type BedAids = {
  readonly showLabels?: boolean;
  readonly showDistanceGuides?: boolean;
};

/** Where a moved or resized bed may go: the space and the footprints it keeps clear of. */
export type BedRoom = {
  readonly garden: GardenDimensions;
  readonly beds: readonly LayoutFootprint[];
};

/** How one bed is drawn: the scale, the theme and whether it is the chosen one. */
export type BedLook = { readonly pixelsPerCm: number; readonly dark: boolean; readonly selected: boolean };

/** What the person may do with one bed: nothing but look, and whether a double click still opens it. */
export type BedAccess = { readonly readOnly?: boolean; readonly allowReadOnlyOpen?: boolean };

/** What one bed reports: choosing it, opening it, and a move as it runs and once it ends. */
export type BedShapeHandlers = {
  readonly onSelect: (activate: boolean) => void;
  readonly onOpen?: () => void;
  readonly onMove: (bedId: string, position: BedPosition) => void;
  readonly onMovingChange: (moving: boolean) => void;
  readonly onMovePreview: (bed: Bed) => void;
};
