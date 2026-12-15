/*
 * Which plant of an area a pointer is on: the pointer, in canvas pixels, is turned back into
 * bed cm through the camera, and the nearest position within 22 pixels wins. Only positions
 * that carry an id can be picked.
 */

import type { PlantPoint } from '@/domain/layout/plantingPlan';
import type { CanvasPoint, PlanCamera } from '@/features/layout-editor/camera/utils/planCamera';

export type PlantCanvasSelection = {
  areaId?: string;
  positions: ReadonlySet<string>;
  onToggle: (positionId: string) => void;
};

export function plantAtPointer(
  points: readonly PlantPoint[],
  areaIndex: number,
  pointer: CanvasPoint,
  view: PlanCamera,
): string | undefined {
  const x = (pointer.x - view.xPx) / view.pixelsPerCm;
  const y = (pointer.y - view.yPx) / view.pixelsPerCm;
  const xCm = view.rotationDeg === 90 ? y : x;
  const yCm = view.rotationDeg === 90 ? -x : y;
  let nearest: string | undefined;
  let limit = (22 / view.pixelsPerCm) ** 2;
  for (const point of points) {
    if (point.areaIndex !== areaIndex || !point.positionId) continue;
    const distance = (point.xCm - xCm) ** 2 + (point.yCm - yCm) ** 2;
    if (distance < limit) {
      nearest = point.positionId;
      limit = distance;
    }
  }
  return nearest;
}
