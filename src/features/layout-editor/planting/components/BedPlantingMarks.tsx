import { mulchedAreas } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { previewPlan } from '@/domain/layout/planPreview';
import { AreaNames } from '@/features/layout-editor/area/components/AreaNames';
import { AreaSurfaceMarks } from '@/features/layout-editor/area/components/AreaSurfaceMarks';
import type { BedLook } from '@/features/layout-editor/drawing/types/bedDrawing';
import { MulchMarks } from '@/features/layout-editor/mulch/components/MulchMarks';
import { useCropColor } from '@/features/layout-editor/planting/hooks/CropColorIndexContext';

import { BedAreaBoundaryMarks } from './BedAreaBoundaryMarks';
import { PlantingMarks } from './PlantingMarks';

type Props = { bed: Bed; look: Omit<BedLook, 'selected'> };

/** What grows in a bed as the garden drawing shows it: its areas, mulch and plants, and the areas' names. */
export function BedPlantingMarks({ bed, look }: Props) {
  const { pixelsPerCm, dark, cameraRotationDeg, nameInside } = look;
  const view = { pixelsPerCm, rotationDeg: cameraRotationDeg };
  const cropColor = useCropColor([bed]);
  const plants = previewPlan(bed.areaPlan, bed);
  return (
    <>
      <AreaSurfaceMarks plan={bed.areaPlan} pixelsPerCm={pixelsPerCm} dark={dark} />
      <MulchMarks areas={mulchedAreas(bed.areaPlan)} points={plants.points} bed={bed} pixelsPerCm={pixelsPerCm} />
      <BedAreaBoundaryMarks bed={bed} pixelsPerCm={pixelsPerCm} dark={dark} />
      {plants.points.length > 0 && (
        <PlantingMarks dark={dark} plants={plants} pixelsPerCm={pixelsPerCm} cropColor={cropColor} />
      )}
      {bed.areaPlan && (
        <AreaNames areas={bed.areaPlan.areas} bed={bed} view={view} dark={dark} bedNameInside={nameInside} />
      )}
    </>
  );
}
