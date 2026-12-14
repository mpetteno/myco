/*
 * The camera that fits a whole garden, or a bed, into a canvas: the scale in pixels per cm, and
 * a quarter turn when that shows the plan larger. With composters outside the garden's
 * rectangle, the view fits the rectangle that takes them in. Null when the canvas has no room.
 * See docs/planting.md, "Lay out the garden".
 */

import type { BedBounds } from '@/domain/layout/bed';
import type { GardenDimensions } from '@/domain/layout/garden';
import type { PlanCamera } from '@/features/layout-editor/camera/utils/planCamera';

type ViewportSizePx = { width: number; height: number };

export function getLayoutBounds(garden: GardenDimensions, footprints: readonly BedBounds[]): BedBounds {
  let left = 0,
    top = 0,
    right = garden.widthCm,
    bottom = garden.lengthCm;
  for (const item of footprints) {
    left = Math.min(left, item.xCm);
    top = Math.min(top, item.yCm);
    right = Math.max(right, item.xCm + item.widthCm);
    bottom = Math.max(bottom, item.yCm + item.lengthCm);
  }
  return { xCm: left, yCm: top, widthCm: right - left, lengthCm: bottom - top };
}

export function getGardenViewport(
  garden: GardenDimensions,
  sizePx: ViewportSizePx,
  layout?: BedBounds,
): PlanCamera | null {
  const paddingPx = layout ? 28 : 18; // Leave room for labels outside composter footprints.
  const availableWidthPx = sizePx.width - paddingPx * 2;
  const availableHeightPx = sizePx.height - paddingPx * 2;
  if (availableWidthPx <= 0 || availableHeightPx <= 0) return null;

  const { widthCm, lengthCm } = layout ?? garden;
  const left = layout?.xCm ?? 0,
    top = layout?.yCm ?? 0;
  const normalScale = Math.min(availableWidthPx / widthCm, availableHeightPx / lengthCm);
  const turnedScale = Math.min(availableWidthPx / lengthCm, availableHeightPx / widthCm);
  const turned = turnedScale > normalScale;
  const pixelsPerCm = turned ? turnedScale : normalScale;
  const widthPx = (turned ? lengthCm : widthCm) * pixelsPerCm;
  const heightPx = (turned ? widthCm : lengthCm) * pixelsPerCm;
  const rotationDeg: 0 | 90 = turned ? 90 : 0;

  // A clockwise quarter turn places the original origin at the upper-right.
  return {
    pixelsPerCm,
    rotationDeg,
    xPx: (sizePx.width - widthPx) / 2 + (turned ? widthPx + top * pixelsPerCm : -left * pixelsPerCm),
    yPx: (sizePx.height - heightPx) / 2 - (turned ? left : top) * pixelsPerCm,
  };
}
