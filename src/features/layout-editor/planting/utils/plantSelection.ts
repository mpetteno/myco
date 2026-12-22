/*
 * Which plant of an area a pointer is on: the pointer, in canvas pixels, is turned back into
 * bed cm through the camera, and the nearest position within 22 pixels wins.
 */

import type { PatternPoint } from '@/domain/layout/planPreviewRows';
import type { CanvasPoint, CanvasCamera } from '@/features/canvas/utils/canvasCamera';

export type PlantCanvasSelection = {
  areaId?: string;
  positions: ReadonlySet<string>;
  onToggle: (positionId: string) => void;
};

export function plantAtPointer(
  points: readonly PatternPoint[],
  areaId: string,
  pointer: CanvasPoint,
  camera: CanvasCamera,
): string | undefined {
  const x = (pointer.xPx - camera.xPx) / camera.pixelsPerCm;
  const y = (pointer.yPx - camera.yPx) / camera.pixelsPerCm;
  const xCm = camera.rotationDeg === 90 ? y : x;
  const yCm = camera.rotationDeg === 90 ? -x : y;
  let nearest: string | undefined;
  let limit = (22 / camera.pixelsPerCm) ** 2;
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
