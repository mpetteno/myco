import { useMemo } from 'react';
import { Shape } from 'react-konva';

import type { PlanArea } from '@/domain/layout/areaPlan';
import type { SizeCm } from '@/domain/layout/garden';
import type { PointCm } from '@/domain/layout/geometry';
import { useMaterialLooks } from '@/features/catalogue/mulch-materials/hooks/useMaterialLooks';
import { createMulchSurface } from '@/features/layout-editor/mulch/utils/mulchRendering';

export function MulchMarks({
  areas,
  points,
  bed,
  pixelsPerCm,
}: {
  areas: readonly PlanArea[];
  points: readonly PointCm[];
  bed: SizeCm;
  pixelsPerCm: number;
}) {
  const { widthCm, lengthCm } = bed;
  // The colour of a material is its look in the catalogue, which a garden without mulch does not read.
  const looks = useMaterialLooks({ enabled: areas.length > 0 });
  // Kept by hand: the mulch is drawn on a canvas of the bed's size.
  const surface = useMemo(
    () => (areas.length ? createMulchSurface(areas, points, { bed: { widthCm, lengthCm }, pixelsPerCm, looks }) : null),
    [areas, points, widthCm, lengthCm, pixelsPerCm, looks],
  );
  return surface ? (
    <Shape listening={false} sceneFunc={(context) => context.drawImage(surface, 0, 0, bed.widthCm, bed.lengthCm)} />
  ) : null;
}
