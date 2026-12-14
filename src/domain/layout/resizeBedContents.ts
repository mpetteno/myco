/*
 * The areas of a bed after the bed changes size: every area edge is scaled and brought to the
 * 5 cm grid once, so areas that touched still touch. Crops, distances, row counts and
 * clearances are not scaled. The bed comes back with an error when its rows no longer fit.
 * See docs/areas.md, "Editor".
 */

import { english } from '@/shared/i18n/i18n';
import type { Translator } from '@/shared/i18n/i18n';

import { rowAreas } from './areaPlan';
import type { BedAreaPlan } from './areaPlan';
import { validateAreaPlan } from './areaPlanValidation';
import type { Bed, BedBounds } from './bed';
import type { GardenDimensions } from './garden';
import { snapToGridCm, GRID_SIZE_CM, isOnGridCm } from './garden';
import { previewPlanting } from './plantingGeometry';

/**
 * Map shared edges once, rather than rounding area widths independently.
 * This preserves adjacency, gaps and IDs through both expansion and shrinking.
 */
export function resizeBedContents(
  original: Bed,
  bounds: BedBounds,
  t: Translator = english,
): { bed: Bed; error: string | null } {
  const bed = { ...original, ...bounds };
  if (![bounds.widthCm, bounds.lengthCm].every((value) => isOnGridCm(value) && value >= GRID_SIZE_CM))
    return { bed, error: t('planting.validation.bedGrid') };
  if (original.widthCm === bounds.widthCm && original.lengthCm === bounds.lengthCm) return { bed, error: null };
  function scale<T extends BedBounds>(area: T): T {
    const edge = (value: number, oldSize: number, newSize: number) =>
      Math.max(0, Math.min(newSize, snapToGridCm((value * newSize) / oldSize)));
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
  let error: string | null = null;
  if (original.areaPlan) {
    bed.areaPlan = { ...original.areaPlan, areas: original.areaPlan.areas.map(scale) };
    error = validateAreaPlan(bed.areaPlan, bed, t);
    if (!error && rowAreas(bed.areaPlan).length) error = plantingFit(bed.areaPlan, bed, t);
  }
  return { bed, error: error ? t('planting.validation.resizeFit', { error }) : null };
}

function plantingFit(plan: BedAreaPlan, size: GardenDimensions, t: Translator) {
  const preview = previewPlanting(plan, size, undefined, t);
  return preview.error ?? (preview.counts.some((area) => !area.plants) ? t('planting.validation.eachFit') : null);
}
