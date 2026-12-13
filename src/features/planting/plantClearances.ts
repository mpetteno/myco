import { english } from '../../shared/i18n/i18n';
import type { Translator } from '../../shared/i18n/i18n';
import type { PlantingArea } from './plantingPlan';
import { patternComponents } from './rowPattern';

export const clearanceSides = ['top', 'right', 'bottom', 'left'] as const;
export type ClearanceSide = (typeof clearanceSides)[number];
export type PlantClearances = Partial<Record<ClearanceSide, number>>;

export const cropMinimumClearance = (area: PlantingArea) =>
  area.pattern
    ? Math.max(...patternComponents(area.pattern).map((entry) => entry.plant.borderDistanceCm ?? 15))
    : (area.plant.borderDistanceCm ?? 15);
export function effectiveClearances(area: PlantingArea): Record<ClearanceSide, number> {
  const minimum = cropMinimumClearance(area);
  return Object.fromEntries(clearanceSides.map((side) => [side, area.clearancesCm?.[side] ?? minimum])) as Record<
    ClearanceSide,
    number
  >;
}

export function validateClearances(area: PlantingArea, version: number, t: Translator = english): string | null {
  if (area.clearancesCm === undefined) return null;
  const values = area.clearancesCm,
    minimum = cropMinimumClearance(area);
  if (
    (version !== 5 && version !== 6) ||
    !values ||
    typeof values !== 'object' ||
    Array.isArray(values) ||
    Object.keys(values).some((key) => !clearanceSides.includes(key as ClearanceSide)) ||
    Object.values(values).some((value) => !Number.isSafeInteger(value) || value < minimum || value % 5 !== 0)
  )
    return t('planting.validation.minimum', { minimum });
  return null;
}
