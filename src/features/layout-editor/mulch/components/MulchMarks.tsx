import { useMemo } from 'react';
import { Shape } from 'react-konva';

import type { PlanArea } from '@/domain/layout/areaPlan';
import type { GardenDimensions } from '@/domain/layout/garden';
import type { PointCm } from '@/domain/layout/geometry';
import { createMulchSurface } from '@/features/layout-editor/mulch/utils/mulchRendering';

export function MulchMarks({
  areas,
  points,
  bed,
  pixelsPerCm,
}: {
  areas: readonly PlanArea[];
  points: readonly PointCm[];
  bed: GardenDimensions;
  pixelsPerCm: number;
}) {
  const { widthCm, lengthCm } = bed;
  // Kept by hand: the mulch is drawn on a canvas of the bed's size.
  const surface = useMemo(
    () => (areas.length ? createMulchSurface(areas, points, { bed: { widthCm, lengthCm }, pixelsPerCm }) : null),
    [areas, points, widthCm, lengthCm, pixelsPerCm],
  );
  return surface ? (
    <Shape listening={false} sceneFunc={(context) => context.drawImage(surface, 0, 0, bed.widthCm, bed.lengthCm)} />
  ) : null;
}
