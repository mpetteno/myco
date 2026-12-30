/*
 * A plan's rectangles as the person sees them: in pixels, with left and top as on the screen
 * although the view may be turned a quarter. Pixels count from where the plan's origin falls,
 * so nothing here depends on how far the view was moved. See docs/planting.md, "Names on the
 * drawing".
 */

import type { PointCm, RectCm } from '@/domain/layout/geometry';

import type { CanvasCamera, CanvasPoint } from './canvasCamera';

/** The scale of the view and its turn. */
export type ScreenView = Pick<CanvasCamera, 'pixelsPerCm' | 'rotationDeg'>;

/** A rectangle on the screen, in pixels from the plan's origin. */
export type ScreenBox = {
  readonly leftPx: number;
  readonly topPx: number;
  readonly widthPx: number;
  readonly heightPx: number;
};

/** Where a rectangle of the plan stands on the screen. */
export function screenBox(rect: RectCm, { pixelsPerCm, rotationDeg }: ScreenView): ScreenBox {
  // A clockwise quarter turn: the plan's x runs down the screen, its y runs to the left.
  const turned = rotationDeg === 90;
  return {
    leftPx: (turned ? -(rect.yCm + rect.lengthCm) : rect.xCm) * pixelsPerCm,
    topPx: (turned ? rect.xCm : rect.yCm) * pixelsPerCm,
    widthPx: (turned ? rect.lengthCm : rect.widthCm) * pixelsPerCm,
    heightPx: (turned ? rect.widthCm : rect.lengthCm) * pixelsPerCm,
  };
}

/** The rectangle of the plan that shows as a box of the screen: what `screenBox` undoes. */
export function planRect(box: ScreenBox, { pixelsPerCm, rotationDeg }: ScreenView): RectCm {
  const turned = rotationDeg === 90;
  return {
    xCm: (turned ? box.topPx : box.leftPx) / pixelsPerCm,
    yCm: (turned ? -(box.leftPx + box.widthPx) : box.topPx) / pixelsPerCm,
    widthCm: (turned ? box.heightPx : box.widthPx) / pixelsPerCm,
    lengthCm: (turned ? box.widthPx : box.heightPx) / pixelsPerCm,
  };
}

/** The point of the plan that shows at a point of the screen. */
export const planPoint = ({ xPx, yPx }: CanvasPoint, { pixelsPerCm, rotationDeg }: ScreenView): PointCm =>
  rotationDeg === 90
    ? { xCm: yPx / pixelsPerCm, yCm: -xPx / pixelsPerCm }
    : { xCm: xPx / pixelsPerCm, yCm: yPx / pixelsPerCm };

/** Whether two boxes share some of the screen; boxes that only touch do not. */
export const boxesOverlap = (a: ScreenBox, b: ScreenBox): boolean =>
  a.leftPx < b.leftPx + b.widthPx &&
  b.leftPx < a.leftPx + a.widthPx &&
  a.topPx < b.topPx + b.heightPx &&
  b.topPx < a.topPx + a.heightPx;

/** The part of the screen two boxes share, or null when they share none. */
export function sharedBox(a: ScreenBox, b: ScreenBox): ScreenBox | null {
  if (!boxesOverlap(a, b)) return null;
  const leftPx = Math.max(a.leftPx, b.leftPx);
  const topPx = Math.max(a.topPx, b.topPx);
  return {
    leftPx,
    topPx,
    widthPx: Math.min(a.leftPx + a.widthPx, b.leftPx + b.widthPx) - leftPx,
    heightPx: Math.min(a.topPx + a.heightPx, b.topPx + b.heightPx) - topPx,
  };
}

/** Whether the whole of `inner` lies within `outer`. */
export const boxHolds = (outer: ScreenBox, inner: ScreenBox): boolean =>
  inner.leftPx >= outer.leftPx &&
  inner.topPx >= outer.topPx &&
  inner.leftPx + inner.widthPx <= outer.leftPx + outer.widthPx &&
  inner.topPx + inner.heightPx <= outer.topPx + outer.heightPx;
