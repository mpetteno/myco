import { english } from '../../shared/i18n/i18n';
import type { Translator } from '../../shared/i18n/i18n';
import { rowAreas } from '../area-editor/areaPlan';
import type { BedAreaPlan } from '../area-editor/areaPlan';
import type { PatternRowArea } from '../area-editor/areaPlanV6';
import type { GardenDimensions } from '../garden/garden';
import { balancedAreaLayout } from './balancedAreaLayout';
import { patternComponentColors, plantingPlanColors } from './patternColors';
import type { CropColorMap } from './patternColors';
import { previewAreaPlanV6 } from './patternGeometry';
import type { PatternPreview } from './patternGeometry';
import type { PlantSnapshot, BedPlantingPlan, PlantPoint } from './plantingPlan';
import { MAX_PREVIEW_PLANTS, validatePlantingPlan } from './plantingPlan';
import { patternComponents, plantPositionId } from './rowPattern';

export type PlantRowGuide = {
  areaIndex: number;
  x1Cm: number;
  y1Cm: number;
  x2Cm: number;
  y2Cm: number;
  warning?: boolean;
  colorKey?: string;
  cropColorIndex?: number;
};
/** The plants of a plan's rows. `counts`, and `areaIndex` on points and guides, follow `rowAreas(plan)`. */
export type PlantingPreview = {
  points: PlantPoint[];
  rowGuides: PlantRowGuide[];
  counts: {
    plants: number;
    rows: number;
    components?: { componentId: string; plant: PlantSnapshot; plants: number }[];
  }[];
  error: string | null;
  patterns?: PatternPreview;
};

/** Lays out the rows of a plan. Only the rows are looked at, so a problem in
 * another area or in the plan's own fields does not hide the plants. */
export function previewPlanting(
  plan: BedAreaPlan,
  bed: GardenDimensions,
  scope?: CropColorMap,
  t: Translator = english,
): PlantingPreview {
  const rows = rowAreas(plan);
  const patterns = previewAreaPlanV6(
    {
      version: 6,
      respectAreaSpacing: false,
      areas: rows.map((row) => ({ ...row, purpose: 'crop', name: '', mulch: [] })),
    },
    bed,
    t,
  );
  const indices = new Map(rows.map((area, index) => [area.id, index]));
  const color = (plant: PlantSnapshot) => JSON.stringify([plant.id, plant.cultivarId ?? null]);
  const colors = new Map(
    patterns.points.map((point) => [JSON.stringify([point.areaId, point.componentId]), color(point.plant)]),
  );
  const scopeColors = plantingPlanColors(plan, scope);
  const componentColors = new Map(rows.map((area) => [area.id, patternComponentColors(area.pattern, scopeColors)]));
  const warned = new Set(
    patterns.warnings.flatMap((warning) =>
      warning.componentIds.map((id) => JSON.stringify([warning.areaId, warning.rowIndex, id])),
    ),
  );
  return {
    patterns,
    error: patterns.error,
    counts: patterns.counts.map((count) => ({
      plants: count.plants,
      rows: count.rows,
      components: count.components,
    })),
    points: patterns.points.map((point) => ({
      ...point,
      areaIndex: indices.get(point.areaId)!,
      colorKey: color(point.plant),
      cropColorIndex: componentColors.get(point.areaId)?.get(point.componentId),
    })),
    rowGuides: patterns.rowGuides.map((guide) => ({
      ...guide,
      areaIndex: indices.get(guide.areaId)!,
      colorKey: colors.get(JSON.stringify([guide.areaId, guide.componentId])),
      cropColorIndex: componentColors.get(guide.areaId)?.get(guide.componentId),
      warning: warned.has(JSON.stringify([guide.areaId, guide.rowIndex, guide.componentId])),
    })),
  };
}

/** The validator's older pass over rows with plain crop fields: whether they fit, and how many plants. */
export function previewPlainRows(
  plan: BedPlantingPlan,
  bed: GardenDimensions,
  t: Translator = english,
): { error: string | null; plants: number } {
  const error = validatePlantingPlan(plan, bed, t);
  if (error) return { error, plants: 0 };
  const layouts = plan.areas.map((area) =>
    balancedAreaLayout(
      { ...area, minimumClearanceCm: area.plant.borderDistanceCm ?? 15, cropName: area.plant.name },
      t,
    ),
  );
  let candidates = 0;
  for (const layout of layouts) {
    if (layout.error) return { error: layout.error, plants: 0 };
    candidates += layout.columns * layout.rows;
    if (!Number.isSafeInteger(candidates) || candidates > MAX_PREVIEW_PLANTS)
      return { error: t('planting.validation.tooManyPlants'), plants: 0 };
  }
  let plants = 0;
  for (const [areaIndex, { columns, rows }] of layouts.entries()) {
    const saved = plan.areas[areaIndex].occupiedPlantPositions;
    const occupied = saved && new Set(saved);
    for (let rowIndex = 0; rowIndex < rows && columns > 0; rowIndex++)
      for (let column = 0; column < columns; column++)
        if (!occupied || occupied.has(plantPositionId(rowIndex, 0, column))) plants++;
  }
  return { error: null, plants };
}

/** The plants of one row area by crop. `index` is the area's place among the plan's row areas. */
export function areaPlantCounts(area: PatternRowArea, preview: PlantingPreview, index: number) {
  if (area.occupiedPlantPositions?.length === 0) return [];
  return (
    preview.counts[index]?.components ?? [
      {
        componentId: 'single',
        plant: patternComponents(area.pattern)[0].plant,
        plants: preview.counts[index]?.plants ?? 0,
      },
    ]
  );
}
