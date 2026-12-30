/*
 * What a bed's area drawing shows: the plan with the selected area's move or resize in progress
 * applied, its plants, and the selected row area with its gaps. The change is applied here once;
 * the drawing draws the areas it gives while a handle is held, and Konva moves a dragged area
 * itself. A camera gesture drops it. A plan's preview the screen already has serves while
 * nothing is in progress.
 */

import { useState } from 'react';

import { rowAreaGapGuides } from '@/domain/layout/areaGapMeasurements';
import type { AreaMeasurement } from '@/domain/layout/areaMeasurements';
import { rowAreas } from '@/domain/layout/areaPlan';
import type { AreaPlan, PatternRowArea, PlanArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import type { CropColorIdentity } from '@/domain/layout/cropColors';
import type { RectCm } from '@/domain/layout/geometry';
import { previewPlan } from '@/domain/layout/planPreview';
import type { PlanPreview } from '@/domain/layout/planPreview';
import { resizePlanAreas } from '@/domain/layout/resizeAreas';
import { useCropColor } from '@/features/layout-editor/planting/hooks/CropColorIndexContext';
import { useChanged } from '@/shared/hooks/useChanged';

/** The plan, its bed, the selected area, the plan's preview when the screen has it, and the areas with locked plants. */
export type AreaCanvasPlanInput = {
  readonly plan: AreaPlan;
  readonly bed: Bed;
  readonly selectedId: string | null;
  readonly preview?: PlanPreview;
  readonly lockedPlants?: ReadonlySet<string>;
};

/** The bounds an area is being moved or resized to, before they are saved. */
export type DraggedArea = RectCm & { readonly id: string };

/** The plan as drawn, its plants and their colours, and the selected area with its place in the plan. */
export type AreaCanvasPlan = {
  /** Shows an area at the bounds it is being moved or resized to; null ends it. */
  readonly previewArea: (preview: DraggedArea | null) => void;
  readonly shown: AreaPlan;
  /** The areas with the selected area's move or resize in progress applied, or null while neither is. */
  readonly resized: readonly PlanArea[] | null;
  readonly preview: PlanPreview;
  readonly cropColor: (crop: CropColorIdentity) => string | undefined;
  readonly selected: PlanArea | undefined;
  readonly areaIndex: number;
  readonly selectedRow: PatternRowArea | undefined;
  readonly measurements: readonly AreaMeasurement[];
};

export function useAreaCanvasPlan(
  { plan, bed, selectedId, preview: planPreview, lockedPlants }: AreaCanvasPlanInput,
  gesturing: boolean,
): AreaCanvasPlan {
  const [draggedArea, setDraggedArea] = useState<DraggedArea | null>(null);
  if (useChanged([gesturing]) && gesturing) setDraggedArea(null);
  const resized = draggedArea?.id === selectedId ? resizePlanAreas(plan, draggedArea, bed, lockedPlants) : null;
  const shown = resized ? { ...plan, areas: resized } : plan;
  const cropColor = useCropColor([{ ...bed, areaPlan: shown }]);
  // One preview serves the drawing and the measurements of the selected row.
  const preview = shown === plan && planPreview ? planPreview : previewPlan(shown, bed);
  const selected = shown.areas.find((area) => area.id === selectedId),
    areaIndex = shown.areas.findIndex((area) => area.id === selectedId);
  const selectedRow: PatternRowArea | undefined = rowAreas(shown).find((area) => area.id === selectedId),
    measurements = selectedRow ? rowAreaGapGuides(selectedRow, preview, shown.areas) : [];
  return {
    previewArea: (dragged) => setDraggedArea(dragged),
    shown,
    resized,
    preview,
    cropColor,
    selected,
    areaIndex,
    selectedRow,
    measurements,
  };
}
