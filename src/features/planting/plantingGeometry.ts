import { english } from '../../shared/i18n/i18n';
import type { Translator } from '../../shared/i18n/i18n';
import type { GardenDimensions } from '../garden/garden';
import { balancedAreaLayout } from './balancedAreaLayout';
import { plantingAreaColors, plantingPlanColors } from './patternColors';
import type { CropColorMap } from './patternColors';
import { previewAreaPlanV6 } from './patternGeometry';
import type { PatternPreview } from './patternGeometry';
import type { PlantSnapshot, BedPlantingPlan, PlantPoint } from './plantingPlan';
import { MAX_PREVIEW_PLANTS, validatePlantingPlan } from './plantingPlan';
import { plantPositionId } from './rowPattern';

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

export function previewPlanting(
  plan: BedPlantingPlan,
  bed: GardenDimensions,
  scope?: CropColorMap,
  t: Translator = english,
): PlantingPreview {
  if (plan.version === 6) {
    const patterns = previewAreaPlanV6(
      {
        version: 6,
        respectAreaSpacing: false,
        areas: plan.areas.map((area) => {
          const { plant, plantSpacingCm, ...row } = area;
          return {
            ...row,
            kind: 'rows',
            purpose: 'crop',
            name: '',
            mulch: [],
            pattern: area.pattern ?? { kind: 'single', plant, plantSpacingCm },
          };
        }),
      },
      bed,
      t,
    );
    const indices = new Map(plan.areas.map((area, index) => [area.id, index]));
    const color = (plant: PlantSnapshot) => JSON.stringify([plant.id, plant.cultivarId ?? null]);
    const colors = new Map(
      patterns.points.map((point) => [JSON.stringify([point.areaId, point.componentId]), color(point.plant)]),
    );
    const scopeColors = plantingPlanColors(plan, scope);
    const componentColors = new Map(plan.areas.map((area) => [area.id, plantingAreaColors(area, scopeColors)]));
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
  const counts: PlantingPreview['counts'] = Array.isArray(plan.areas)
    ? plan.areas.map(() => ({ plants: 0, rows: 0 }))
    : [];
  const fail = (error: string): PlantingPreview => ({
    points: [],
    rowGuides: [],
    counts: counts.map(() => ({ plants: 0, rows: 0 })),
    error,
  });
  const error = validatePlantingPlan(plan, bed, t);
  if (error) return fail(error);
  const scopeColors = plantingPlanColors(plan, scope);
  const colors = plan.areas.map((area) => plantingAreaColors(area, scopeColors).get('single'));
  const layouts = plan.areas.map((area) => balancedAreaLayout(area, t));
  let candidates = 0;
  for (const layout of layouts) {
    if (layout.error) return fail(layout.error);
    candidates += layout.columns * layout.rows;
    if (!Number.isSafeInteger(candidates) || candidates > MAX_PREVIEW_PLANTS)
      return fail(t('planting.validation.tooManyPlants'));
  }
  const points: PlantPoint[] = [],
    rowGuides: PlantRowGuide[] = [];
  for (const [areaIndex, layout] of layouts.entries()) {
    const { alongWidth, alongStart, alongEnd, plantStep, columns, rows, rowPosition } = layout;
    const savedPositions = plan.areas[areaIndex].occupiedPlantPositions;
    const occupied = savedPositions && new Set(savedPositions);
    for (let rowIndex = 0; rowIndex < rows && columns > 0; rowIndex++) {
      const across = rowPosition(rowIndex);
      let populated = false;
      for (let column = 0; column < columns; column++) {
        const along = alongStart + column * plantStep;
        const positionId = plantPositionId(rowIndex, 0, column);
        const point: PlantPoint = {
          xCm: alongWidth ? along : across,
          yCm: alongWidth ? across : along,
          areaIndex,
          rowIndex,
          positionId,
          cropColorIndex: colors[areaIndex],
        };
        if (occupied && !occupied.has(positionId)) continue;
        points.push(point);
        counts[areaIndex].plants++;
        populated = true;
      }
      if (populated) {
        counts[areaIndex].rows++;
        const reference = plan.areas[areaIndex].plant.rowSpacingCm;
        const warning =
          reference !== null &&
          ((rowIndex > 0 && across - rowPosition(rowIndex - 1) < reference) ||
            (rowIndex + 1 < rows && rowPosition(rowIndex + 1) - across < reference));
        rowGuides.push({
          areaIndex,
          warning,
          cropColorIndex: colors[areaIndex],
          x1Cm: alongWidth ? alongStart : across,
          y1Cm: alongWidth ? across : alongStart,
          x2Cm: alongWidth ? alongEnd : across,
          y2Cm: alongWidth ? across : alongEnd,
        });
      }
    }
  }
  return { points, rowGuides, counts, error: null };
}

export function areaPlantCounts(plan: BedPlantingPlan, preview: PlantingPreview, index: number) {
  const area = plan.areas[index];
  if (area.occupiedPlantPositions?.length === 0) return [];
  return (
    preview.counts[index]?.components ?? [
      { componentId: 'single', plant: area.plant, plants: preview.counts[index]?.plants ?? 0 },
    ]
  );
}
