/*
 * The rows of a plan as the canvas and the summaries read them: the preview of
 * patternGeometry.ts, with each point and guide given its area's place among the plan's row
 * areas and its crop's colour. Only the rows are looked at, so an error elsewhere hides no plant.
 * See docs/areas.md.
 */

import { english } from '@/shared/i18n/i18n';
import type { Translator } from '@/shared/i18n/i18n';

import { rowAreas, AREA_PLAN_FORMAT } from './areaPlan';
import type { BedAreaPlan, PatternRowArea } from './areaPlan';
import { patternComponentColors, plantingPlanColors } from './cropColors';
import type { CropColorMap } from './cropColors';
import type { GardenDimensions } from './garden';
import { previewAreaPlan } from './patternGeometry';
import type { PatternPreview } from './patternGeometry';
import type { PlantSnapshot, PlantPoint } from './plantingPlan';
import { patternComponents } from './rowPattern';

export type PlantRowGuide = {
  readonly areaIndex: number;
  readonly x1Cm: number;
  readonly y1Cm: number;
  readonly x2Cm: number;
  readonly y2Cm: number;
  readonly warning?: boolean;
  readonly colorKey?: string;
  readonly cropColorIndex?: number;
};

/** The plants of a plan's rows. `counts`, and `areaIndex` on points and guides, follow `rowAreas(plan)`. */
export type PlantingPreview = {
  readonly points: readonly PlantPoint[];
  readonly rowGuides: readonly PlantRowGuide[];
  readonly counts: readonly {
    readonly plants: number;
    readonly rows: number;
    readonly components?: readonly {
      readonly componentId: string;
      readonly plant: PlantSnapshot;
      readonly plants: number;
    }[];
  }[];
  readonly error: string | null;
  readonly patterns?: PatternPreview;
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
  const patterns = previewRows(rows, bed, t);
  const indices = new Map(rows.map((area, index) => [area.id, index]));
  const color = (plant: PlantSnapshot) => JSON.stringify([plant.id, plant.cultivarId ?? null]);
  const colors = new Map(
    patterns.points.map((point) => [JSON.stringify([point.areaId, point.componentId]), color(point.plant)]),
  );
  const scopeColors = plantingPlanColors(plan, scope);
  const componentColors = new Map(rows.map((area) => [area.id, patternComponentColors(area.pattern, scopeColors)]));
  // A row-spacing warning is about the gap after its row, so it marks the rows on both sides.
  const warned = new Set(
    patterns.warnings.flatMap((warning) =>
      (warning.kind === 'row-spacing' ? [warning.rowIndex, warning.rowIndex + 1] : [warning.rowIndex]).flatMap(
        (rowIndex) => warning.componentIds.map((id) => JSON.stringify([warning.areaId, rowIndex, id])),
      ),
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

/** The plants of one row area by crop. `index` is the area's place among the plan's row areas. */
export function areaPlantCounts(
  area: PatternRowArea,
  preview: PlantingPreview,
  index: number,
): readonly { componentId: string; plant: PlantSnapshot; plants: number }[] {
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

// The pattern preview of the row areas alone, as a plan of their own.
function previewRows(rows: readonly PatternRowArea[], bed: GardenDimensions, t: Translator): PatternPreview {
  return previewAreaPlan(
    {
      version: AREA_PLAN_FORMAT,
      respectAreaSpacing: false,
      areas: rows.map((row) => ({ ...row, purpose: 'crop', name: '', mulch: [] })),
    },
    bed,
    t,
  );
}
