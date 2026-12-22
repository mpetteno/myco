import { useMemo } from 'react';

import { mulchedAreas, rowAreas } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { previewPlanting } from '@/domain/layout/plantingGeometry';
import { AreaSurfaceMarks } from '@/features/layout-editor/area/components/AreaSurfaceMarks';
import { MulchMarks } from '@/features/layout-editor/mulch/components/MulchMarks';
import { useGardenCropColors } from '@/features/layout-editor/planting/hooks/CropColorContext';

import { BedAreaBoundaryMarks } from './BedAreaBoundaryMarks';
import { PlantingMarks } from './PlantingMarks';

export function BedPlantingMarks({ bed, pixelsPerCm, dark }: { bed: Bed; pixelsPerCm: number; dark: boolean }) {
  const cropColors = useGardenCropColors([bed]);
  const { areaPlan, widthCm, lengthCm } = bed;
  const points = useMemo(
    () =>
      areaPlan && rowAreas(areaPlan).length ? previewPlanting(areaPlan, { widthCm, lengthCm }, cropColors).points : [],
    [areaPlan, widthCm, lengthCm, cropColors],
  );
  return (
    <>
      <AreaSurfaceMarks plan={bed.areaPlan} pixelsPerCm={pixelsPerCm} dark={dark} />
      <MulchMarks areas={mulchedAreas(bed.areaPlan)} points={points} bed={bed} pixelsPerCm={pixelsPerCm} />
      <BedAreaBoundaryMarks bed={bed} pixelsPerCm={pixelsPerCm} dark={dark} />
      {points.length > 0 && <PlantingMarks dark={dark} points={points} pixelsPerCm={pixelsPerCm} />}
    </>
  );
}
