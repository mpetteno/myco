/*
 * Which plant of a bed a pointer is on, while plants are picked: the pointer, in canvas pixels, is
 * turned back into bed cm through the camera, and the nearest position within 22 pixels wins,
 * whatever area it stands in. Away from every plant, the area under the pointer is meant. A draft
 * picks empty places the same way, to plant them again.
 */

import type { PlanArea } from '@/domain/layout/areaPlan';
import type { PatternPoint } from '@/domain/layout/planPreviewRows';
import type { CanvasPoint, CanvasCamera } from '@/features/canvas/utils/canvasCamera';
import { planPoint } from '@/features/canvas/utils/screenBox';

/** One plant of a bed: its area, and its position there. */
export type PlantPosition = Pick<PatternPoint, 'areaId' | 'positionId'>;

/** The positions picked in each area that has some. */
export type PickedPositions = ReadonlyMap<string, ReadonlySet<string>>;

export type PlantCanvasSelection = {
  readonly picked: PickedPositions;
  readonly onToggle: (plant: PlantPosition) => void;
  /** The empty places that are picked in place of the plants. */
  readonly empty?: readonly PatternPoint[];
};

/** What a tap means while plants are picked: a plant, or the area without one there. */
export type PlantTap = { readonly plant?: PlantPosition; readonly areaId?: string };

const REACH_PX = 22;

export function plantTap(
  { points, areas }: { points: readonly PatternPoint[]; areas: readonly PlanArea[] },
  pointer: CanvasPoint,
  camera: CanvasCamera,
): PlantTap {
  const { xCm, yCm } = planPoint({ xPx: pointer.xPx - camera.xPx, yPx: pointer.yPx - camera.yPx }, camera);
  let nearest: PatternPoint | undefined;
  let limit = (REACH_PX / camera.pixelsPerCm) ** 2;
  for (const point of points) {
    const distance = (point.xCm - xCm) ** 2 + (point.yCm - yCm) ** 2;
    if (distance >= limit) continue;
    nearest = point;
    limit = distance;
  }
  if (nearest) return { plant: { areaId: nearest.areaId, positionId: nearest.positionId } };
  const area = areas.find(
    (item) => xCm >= item.xCm && xCm <= item.xCm + item.widthCm && yCm >= item.yCm && yCm <= item.yCm + item.lengthCm,
  );
  return { areaId: area?.id };
}
