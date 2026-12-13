import { useMemo } from 'react';

import { rowAreas, savedMulchPlan } from '@/features/area-editor/areaPlan';
import { AreaSurfaceMarks } from '@/features/area-editor/AreaSurfaceMarks';
import type { Bed } from '@/features/beds/bed';
import { MulchMarks } from '@/features/mulch/MulchMarks';

import { BedAreaBoundaryMarks } from './BedAreaBoundaryMarks';
import { useGardenCropColors } from './CropColorContext';
import { previewPlanting } from './plantingGeometry';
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
