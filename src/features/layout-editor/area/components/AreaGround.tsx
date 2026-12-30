import { mulchedAreas } from '@/domain/layout/areaPlan';
import type { AreaPlan } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import type { PointCm } from '@/domain/layout/geometry';
import { GardenGrid } from '@/features/layout-editor/drawing/components/GardenGrid';
import { MulchMarks } from '@/features/layout-editor/mulch/components/MulchMarks';

import { AreaSurfaceMarks } from './AreaSurfaceMarks';

type Props = {
  bed: Bed;
  plan: AreaPlan;
  /** The plants, which the mulch leaves room for. */
  points: readonly PointCm[];
  pixelsPerCm: number;
  dark: boolean;
};

/** What lies on the ground of a bed's own drawing, under its plants: sown areas, mulch and the grid. */
export function AreaGround({ bed, plan, points, pixelsPerCm, dark }: Props) {
  return (
    <>
      <AreaSurfaceMarks plan={plan} pixelsPerCm={pixelsPerCm} dark={dark} />
      <MulchMarks areas={mulchedAreas(plan)} points={points} bed={bed} pixelsPerCm={pixelsPerCm} />
      <GardenGrid widthCm={bed.widthCm} lengthCm={bed.lengthCm} pixelsPerCm={pixelsPerCm} dark={dark} surface="bed" />
    </>
  );
}
