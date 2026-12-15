import { useMemo } from 'react';
import { Shape } from 'react-konva';

import type { BedBounds } from '@/domain/layout/bed';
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
  bounds,
}: {
  plan?: BedMulchPlan;
  points: readonly PlantPoint[];
  bed: GardenDimensions;
  pixelsPerCm: number;
  preview?: MulchLayerPreview;
  bounds?: BedBounds;
}) {
  const { widthCm, lengthCm } = bed;
  const surface = useMemo(
    () =>
      plan?.areas.length
        ? createMulchSurface(plan, points, { bed: { widthCm, lengthCm }, pixelsPerCm, preview, bounds })
        : null,
    [plan, points, widthCm, lengthCm, pixelsPerCm, preview, bounds],
  );
  return surface ? (
    <Shape
      listening={false}
      sceneFunc={(context) =>
        context.drawImage(
          surface,
          bounds?.xCm ?? 0,
          bounds?.yCm ?? 0,
          bounds?.widthCm ?? bed.widthCm,
          bounds?.lengthCm ?? bed.lengthCm,
        )
      }
    />
  ) : null;
}
