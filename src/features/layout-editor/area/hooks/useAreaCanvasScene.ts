/*
 * What a bed's area drawing shows: the plan with a resize in progress applied, its plants, and
 * the selected row area with its gaps. The resize is applied here once, and the drawing draws
 * the areas it gives; a camera gesture drops it. A plan's preview the screen already has serves
 * while no resize is in progress.
 */

import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import { getEditorAreaMeasurements } from '@/domain/layout/areaGapMeasurements';
import type { AreaMeasurement } from '@/domain/layout/areaMeasurements';
import { rowAreas } from '@/domain/layout/areaPlan';
import type { BedAreaPlan, PatternRowArea, PlanArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import type { CropIdentity } from '@/domain/layout/cropColors';
import { previewPlan } from '@/domain/layout/planPreview';
import type { PlanPreview } from '@/domain/layout/planPreview';
import { resizePlanAreas } from '@/domain/layout/resizeAreas';
import { useCropColor } from '@/features/layout-editor/planting/hooks/CropColorContext';
import { useChanged } from '@/shared/hooks/useChanged';

/** The plan, its bed, the selected area, and the plan's preview when the screen has it. */
export type AreaCanvasSceneInput = {
  readonly plan: BedAreaPlan;
  readonly bed: Bed;
  readonly selectedId: string | null;
  readonly preview?: PlanPreview;
};

/** The plan as drawn, its plants and their colours, and the selected area with its index among the row areas. */
export type AreaCanvasScene = {
  readonly setTransient: Dispatch<SetStateAction<Bed | null>>;
  readonly shown: BedAreaPlan;
  /** The areas with the resize in progress applied, or null while none is. */
  readonly resized: readonly PlanArea[] | null;
  readonly preview: PlanPreview;
  readonly cropColor: (crop: CropIdentity) => string | undefined;
  readonly selected: PlanArea | undefined;
  readonly index: number;
  readonly row: PatternRowArea | undefined;
  readonly measurements: readonly AreaMeasurement[];
};

export function useAreaCanvasScene(
  { plan, bed, selectedId, preview: planPreview }: AreaCanvasSceneInput,
  gesturing: boolean,
): AreaCanvasScene {
  const [transient, setTransient] = useState<Bed | null>(null);
  if (useChanged([gesturing]) && gesturing) setTransient(null);
  const resized = transient?.id === selectedId ? resizePlanAreas(plan, transient.id, transient, bed) : null;
  const shown = resized ? { ...plan, areas: resized } : plan;
  const cropColor = useCropColor([{ ...bed, areaPlan: shown }]);
  const rows = rowAreas(shown);
  // One preview serves the drawing and the measurements of the selected row.
  const preview = shown === plan && planPreview ? planPreview : previewPlan(shown, bed);
  const selected = shown.areas.find((area) => area.id === selectedId),
    index = rows.findIndex((area) => area.id === selectedId);
  const row: PatternRowArea | undefined = rows[index],
    measurements = row ? getEditorAreaMeasurements(row, preview, shown.areas) : [];
  return { setTransient, shown, resized, preview, cropColor, selected, index, row, measurements };
}
