import { useMemo } from 'react';

import { rowAreas, savedMulchPlan } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { previewPlanting } from '@/domain/layout/plantingGeometry';
import { AreaSurfaceMarks } from '@/features/layout-editor/area/components/AreaSurfaceMarks';
import { MulchMarks } from '@/features/layout-editor/mulch/components/MulchMarks';
import { useGardenCropColors } from '@/features/layout-editor/planting/hooks/CropColorContext';

import { BedAreaBoundaryMarks } from './BedAreaBoundaryMarks';
import { PlantingMarks } from './PlantingMarks';

export function BedPlantingMarks({ bed, pixelsPerCm, dark }: { bed: Bed; pixelsPerCm: number; dark: boolean }) {
  const cropColors = useGardenCropColors([bed]);
  const points = useMemo(() => {
    const plan = bed.areaPlan;
    return plan && rowAreas(plan).length ? previewPlanting(plan, bed, cropColors).points : [];
  }, [bed.areaPlan, bed.widthCm, bed.lengthCm, cropColors]);
  return (
    <>
      <AreaSurfaceMarks plan={bed.areaPlan} pixelsPerCm={pixelsPerCm} dark={dark} />
      <MulchMarks plan={savedMulchPlan(bed)} points={points} bed={bed} pixelsPerCm={pixelsPerCm} />
      <BedAreaBoundaryMarks bed={bed} pixelsPerCm={pixelsPerCm} dark={dark} />
      {points.length > 0 && <PlantingMarks dark={dark} points={points} pixelsPerCm={pixelsPerCm} />}
    </>
  );
}
