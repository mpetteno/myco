/*
 * The prop groups of the bed drawing on a plan canvas: what it is drawn in, which bed is chosen,
 * what may change and what the beds must keep clear of.
 */

import type { ReactNode } from 'react';

import type { Bed, LayoutFootprint } from '@/domain/layout/bed';
import type { SizeCm } from '@/domain/layout/garden';
import type { RectCm, PointCm } from '@/domain/layout/geometry';
import type { BedNamePlace } from '@/features/layout-editor/drawing/utils/bedNamePlaces';
import type { Message } from '@/shared/i18n/i18n';

/** Where the beds are drawn: the space they sit in, the scale, the theme and the camera's turn. */
export type BedDrawingContext = {
  readonly garden: SizeCm;
  readonly pixelsPerCm: number;
  readonly dark: boolean;
  readonly cameraRotationDeg: 0 | 90;
};

/** Which bed is chosen, and what choosing, opening or previewing one reports. */
export type BedSelection = {
  readonly selectedId: string | null;
  readonly onSelect: (id: string | null, openDetails: boolean) => void;
  /** A click with Shift, Ctrl or Cmd held: chooses this one too. Without it such a click is as any other. */
  readonly onSelectAlso?: (id: string) => void;
  /** Those chosen together, which look selected. */
  readonly chosenIds?: readonly string[];
  readonly onOpen?: (id: string) => void;
  /** Lets a double click open a bed that cannot be edited. */
  readonly allowReadOnlyOpen?: boolean;
  readonly onPreview?: (bed: Bed | null) => void;
};

/** What may change, and how a move or resize is reported. */
export type BedEdits = {
  readonly onMove: (id: string, position: PointCm) => void;
  readonly onResize: (id: string, bounds: RectCm) => void;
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
  /** The names already written on the drawing, which the beds' names keep clear of; a bed may be moved over one. */
  readonly names?: readonly LayoutFootprint[];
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
  readonly garden: SizeCm;
  readonly beds: readonly LayoutFootprint[];
};

/** How one bed is drawn: the scale, the theme, the camera's turn and whether it is the chosen one. */
export type BedLook = Omit<BedDrawingContext, 'garden'> & {
  readonly selected: boolean;
  /** The edge, as seen on the screen, along whose inside the bed's own name is drawn. */
  readonly nameInside?: BedNamePlace['inside'];
};

/** What the person may do with one bed: nothing but look, and whether a double click still opens it. */
export type BedAccess = { readonly readOnly?: boolean; readonly allowReadOnlyOpen?: boolean };

/** What one bed reports: choosing it, opening it, and a move as it runs and once it ends. */
export type BedShapeHandlers = {
  readonly onSelect: (openDetails: boolean) => void;
  readonly onSelectAlso?: () => void;
  readonly onOpen?: () => void;
  readonly onMove: (bedId: string, position: PointCm) => void;
  readonly onMovingChange: (moving: boolean) => void;
  readonly onMovePreview: (bed: Bed) => void;
};
