/*
 * What a bed's area drawing shows: the plan with a resize in progress applied, its plants, and
 * the selected row area with its gaps. A camera gesture drops the resize preview.
 */

import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import { getEditorAreaMeasurements } from '@/domain/layout/areaGapMeasurements';
import type { AreaMeasurement } from '@/domain/layout/areaMeasurements';
import { rowAreas } from '@/domain/layout/areaPlan';
import type { BedAreaPlan, PatternRowArea, PlanArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { previewPlanting } from '@/domain/layout/plantingGeometry';
import type { PlantingPreview } from '@/domain/layout/plantingGeometry';
import { resizePlanAreas } from '@/domain/layout/resizeAreas';
import { useGardenCropColors } from '@/features/layout-editor/planting/hooks/CropColorContext';
import { useChanged } from '@/shared/hooks/useChanged';

/** The plan as drawn, its plants, and the selected area with its index among the row areas. */
export type AreaCanvasScene = {
  readonly setTransient: Dispatch<SetStateAction<Bed | null>>;
  readonly shown: BedAreaPlan;
  readonly preview: Pick<PlantingPreview, 'points' | 'rowGuides'>;
  readonly selected: PlanArea | undefined;
  readonly index: number;
  readonly row: PatternRowArea | undefined;
  readonly measurements: readonly AreaMeasurement[];
};

export function useAreaCanvasScene(
  { plan, bed, selectedId }: { plan: BedAreaPlan; bed: Bed; selectedId: string | null },
  gesturing: boolean,
): AreaCanvasScene {
  const [transient, setTransient] = useState<Bed | null>(null);
  if (useChanged([gesturing]) && gesturing) setTransient(null);
  const shown =
    transient?.id === selectedId
      ? { ...plan, areas: resizePlanAreas(plan, transient.id, transient, bed) ?? plan.areas }
      : plan;
  const cropColors = useGardenCropColors([{ ...bed, areaPlan: shown }]);
  const rows = rowAreas(shown);
  // One preview serves the drawing and the measurements of the selected row.
  const planting = rows.length ? previewPlanting(shown, bed, cropColors) : undefined;
  const preview = planting ?? { points: [], rowGuides: [] };
  const selected = shown.areas.find((area) => area.id === selectedId),
    index = rows.findIndex((area) => area.id === selectedId);
  const row: PatternRowArea | undefined = rows[index],
    measurements =
      row && planting ? getEditorAreaMeasurements(shown, row, bed, { obstacles: shown.areas, preview: planting }) : [];
  return { setTransient, shown, preview, selected, index, row, measurements };
}
