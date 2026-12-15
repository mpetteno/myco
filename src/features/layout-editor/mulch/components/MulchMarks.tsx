import { useMemo } from 'react';
import { Shape } from 'react-konva';

import type { GardenDimensions } from '@/domain/layout/garden';
import type { BedMulchPlan } from '@/domain/layout/mulchPlan';
import type { PlantPoint } from '@/domain/layout/plantingPlan';
import { createMulchSurface } from '@/features/layout-editor/mulch/utils/mulchRendering';
import type { MulchLayerPreview } from '@/features/layout-editor/mulch/utils/mulchRendering';

export function MulchMarks({
  plan,
  points,
  bed,
  pixelsPerCm,
  preview = null,
}: {
  plan?: BedMulchPlan;
  points: readonly PlantPoint[];
  bed: GardenDimensions;
  pixelsPerCm: number;
  preview?: MulchLayerPreview;
}) {
  const { widthCm, lengthCm } = bed;
  const surface = useMemo(
    () =>
      plan?.areas.length
        ? createMulchSurface(plan, points, { bed: { widthCm, lengthCm }, pixelsPerCm, preview })
        : null,
    [plan, points, widthCm, lengthCm, pixelsPerCm, preview],
  );
  return surface ? (
    <Shape listening={false} sceneFunc={(context) => context.drawImage(surface, 0, 0, bed.widthCm, bed.lengthCm)} />
  ) : null;
}
