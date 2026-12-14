/*
 * The camera that centres one area of a bed in the canvas, at `zoom` times the scale at which
 * the area alone would fit. Positions are in pixels and the scale in pixels per cm; the view
 * turns a quarter when the area fits the canvas better that way.
 */

import type { BedBounds } from '@/domain/layout/bed';
import type { PlanCamera } from '@/features/layout-editor/camera/utils/planCamera';
import { getGardenViewport } from '@/features/layout-editor/garden/utils/gardenViewport';

export type AreaFocus = { kind: 'planting' | 'mulch'; id: string };

export function getAreaViewport(
  area: BedBounds,
  sizePx: { width: number; height: number },
  zoom = 1,
): PlanCamera | null {
  const view = getGardenViewport(area, sizePx);
  if (!view) return null;
  const pixelsPerCm = view.pixelsPerCm * zoom;
  return {
    ...view,
    pixelsPerCm,
    xPx:
      sizePx.width / 2 +
      (view.xPx - sizePx.width / 2) * zoom -
      (view.rotationDeg === 90 ? -area.yCm : area.xCm) * pixelsPerCm,
    yPx:
      sizePx.height / 2 +
      (view.yPx - sizePx.height / 2) * zoom -
      (view.rotationDeg === 90 ? area.xCm : area.yCm) * pixelsPerCm,
  };
}
