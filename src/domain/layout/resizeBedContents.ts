/*
 * The areas of a bed after the bed changes size: every area edge is scaled and brought to the
 * 5 cm grid once, so areas that touched still touch. Crops, distances, row counts and
 * clearances are not scaled. The bed comes back with an error when its rows no longer fit.
 * See docs/areas.md, "Editor".
 */

import type { Message } from '@/shared/i18n/i18n';

import { rowAreas } from './areaPlan';
import { validateAreaPlan } from './areaPlanValidation';
import type { Bed } from './bed';
import { snapToGridCm, GRID_SIZE_CM, isOnGridCm } from './garden';
import type { RectCm } from './geometry';
import { previewPlan } from './planPreview';

/**
 * Map shared edges once, rather than rounding area widths independently.
 * This preserves adjacency, gaps and IDs through both expansion and shrinking.
 */
export function resizeBedContents(original: Bed, bounds: RectCm): { bed: Bed; error: Message | null } {
  const bed = { ...original, ...bounds };
  if (![bounds.widthCm, bounds.lengthCm].every((value) => isOnGridCm(value) && value >= GRID_SIZE_CM))
    return { bed, error: { key: 'planting.validation.bedGrid' } };
  if (original.widthCm === bounds.widthCm && original.lengthCm === bounds.lengthCm) return { bed, error: null };
  function scale<T extends RectCm>(area: T): T {
    const edge = (valueCm: number, oldSizeCm: number, newSizeCm: number) =>
      Math.max(0, Math.min(newSizeCm, snapToGridCm((valueCm * newSizeCm) / oldSizeCm)));
    const xCm = edge(area.xCm, original.widthCm, bounds.widthCm),
      yCm = edge(area.yCm, original.lengthCm, bounds.lengthCm);
    return {
      ...area,
      xCm,
      yCm,
      widthCm: edge(area.xCm + area.widthCm, original.widthCm, bounds.widthCm) - xCm,
      lengthCm: edge(area.yCm + area.lengthCm, original.lengthCm, bounds.lengthCm) - yCm,
    };
  }
  let error: Message | null = null;
  if (original.areaPlan) {
    const areas = original.areaPlan.areas.map(scale);
    bed.areaPlan = { ...original.areaPlan, areas };
    // The database refuses a new size for a row area that records which of its positions are planted.
    const plantedResized = original.areaPlan.areas.some(
      (area, index) =>
        area.kind === 'rows' &&
        area.occupiedPlantPositions !== undefined &&
        (area.widthCm !== areas[index].widthCm || area.lengthCm !== areas[index].lengthCm),
    );
    if (plantedResized) return { bed, error: { key: 'planting.validation.resizePlanted' } };
    error = validateAreaPlan(bed.areaPlan, bed);
    if (!error && rowAreas(bed.areaPlan).length) error = plantingFit(original, bed);
  }
  return { bed, error: error ? { key: 'planting.validation.resizeFit', values: { error } } : null };
}

// Areas are judged by their layout, not by what is in the ground: a row area whose layout held
// plants must still hold some, and one whose layout held none may stay empty.
function plantingFit(original: Bed, resized: Bed): Message | null {
  const preview = previewPlan(resized.areaPlan, resized, { planned: true });
  if (preview.error) return preview.error;
  const before = previewPlan(original.areaPlan, original, { planned: true }).areas;
  return [...preview.areas].some(([id, area]) => !area.plants && before.get(id)?.plants)
    ? { key: 'planting.validation.eachFit' }
    : null;
}
