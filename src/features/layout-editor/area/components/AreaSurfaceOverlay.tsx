import { areaMulchPlan } from '@/domain/layout/areaPlan';
import type { BedAreaPlan } from '@/domain/layout/areaPlan';
import type { Bed, BedBounds } from '@/domain/layout/bed';
import type { PlantingPreview } from '@/domain/layout/plantingGeometry';
import type { PlanCamera } from '@/features/layout-editor/camera/utils/planCamera';
import { GardenGrid } from '@/features/layout-editor/garden/components/GardenGrid';
import { MulchMarks } from '@/features/layout-editor/mulch/components/MulchMarks';

import { AreaSurfaceMarks } from './AreaSurfaceMarks';

type Props = {
  plan: BedAreaPlan;
  bed: Bed;
  points: PlantingPreview['points'];
  view: PlanCamera;
  dark: boolean;
  /** The area the drawing is zoomed onto; mulch is drawn only inside it. */
  bounds: BedBounds | undefined;
};

export function AreaSurfaceOverlay({ plan, bed, points, view, dark, bounds }: Props) {
  return (
    <>
      <AreaSurfaceMarks plan={plan} pixelsPerCm={view.pixelsPerCm} dark={dark} />
      <MulchMarks plan={areaMulchPlan(plan)} points={points} bed={bed} pixelsPerCm={view.pixelsPerCm} bounds={bounds} />
      <GardenGrid
        widthCm={bed.widthCm}
        lengthCm={bed.lengthCm}
        pixelsPerCm={view.pixelsPerCm}
        dark={dark}
        surface="bed"
      />
    </>
  );
}
