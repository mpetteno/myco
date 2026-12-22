/*
 * Which plant of an area a pointer is on: the pointer, in canvas pixels, is turned back into
 * bed cm through the camera, and the nearest position within 22 pixels wins.
 */

import type { PatternPoint } from '@/domain/layout/planPreviewRows';
import type { CanvasPoint, PlanCamera } from '@/features/canvas/utils/planCamera';

export type PlantCanvasSelection = {
  areaId?: string;
  positions: ReadonlySet<string>;
  onToggle: (positionId: string) => void;
};

export function plantAtPointer(
  points: readonly PatternPoint[],
  areaId: string,
  pointer: CanvasPoint,
  view: PlanCamera,
): string | undefined {
  const x = (pointer.xPx - view.xPx) / view.pixelsPerCm;
  const y = (pointer.yPx - view.yPx) / view.pixelsPerCm;
  const xCm = view.rotationDeg === 90 ? y : x;
  const yCm = view.rotationDeg === 90 ? -x : y;
  let nearest: string | undefined;
  let limit = (22 / view.pixelsPerCm) ** 2;
  for (const point of points) {
    if (point.areaId !== areaId) continue;
    const distance = (point.xCm - xCm) ** 2 + (point.yCm - yCm) ** 2;
    if (distance < limit) {
      nearest = point.positionId;
      limit = distance;
    }
  }
  return nearest;
}
