import { mulchedAreas } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { previewPlan } from '@/domain/layout/planPreview';
import { AreaSurfaceMarks } from '@/features/layout-editor/area/components/AreaSurfaceMarks';
import { MulchMarks } from '@/features/layout-editor/mulch/components/MulchMarks';
import { useCropColor } from '@/features/layout-editor/planting/hooks/CropColorIndexContext';

import { BedAreaBoundaryMarks } from './BedAreaBoundaryMarks';
import { PlantingMarks } from './PlantingMarks';

export function BedPlantingMarks({ bed, pixelsPerCm, dark }: { bed: Bed; pixelsPerCm: number; dark: boolean }) {
  const cropColor = useCropColor([bed]);
  const { points } = previewPlan(bed.areaPlan, bed);
  return (
    <>
      <AreaSurfaceMarks plan={bed.areaPlan} pixelsPerCm={pixelsPerCm} dark={dark} />
      <MulchMarks areas={mulchedAreas(bed.areaPlan)} points={points} bed={bed} pixelsPerCm={pixelsPerCm} />
      <BedAreaBoundaryMarks bed={bed} pixelsPerCm={pixelsPerCm} dark={dark} />
      {points.length > 0 && (
        <PlantingMarks dark={dark} points={points} pixelsPerCm={pixelsPerCm} cropColor={cropColor} />
      )}
    </>
  );
}
