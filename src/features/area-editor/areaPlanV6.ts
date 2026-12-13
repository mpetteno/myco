import { english } from '../../shared/i18n/i18n';
import type { Translator } from '../../shared/i18n/i18n';
import type { GardenDimensions } from '../garden/garden';
import type { RowLayoutArea } from '../planting/balancedAreaLayout';
import type { ClearanceArea } from '../planting/plantClearances';
import type { RowDirection } from '../planting/plantingPlan';
import type { RowPattern } from '../planting/rowPattern';
import { patternComponents, validPlantPositionId, validateRowPattern } from '../planting/rowPattern';
import type { BedAreaPlan, PlainPlanArea, PlainRowArea } from './areaPlan';
import { validateAreaPlan } from './areaPlan';

export type PatternRowArea = Omit<PlainRowArea, 'plant' | 'plantSpacingCm' | 'rowDirection' | 'rowCount'> & {
  rowDirection: RowDirection;
  rowCount: number | null;
  pattern: RowPattern;
  pendingTransplantCropKeys?: string[];
  occupiedPlantPositions?: string[];
};

export function patternMinimum(area: PatternRowArea): number {
  return Math.max(...patternComponents(area.pattern).map((entry) => entry.plant.borderDistanceCm ?? 15));
}
/** The clearances a row asks for and the smallest its crops allow. */
export const rowClearances = (area: PatternRowArea): ClearanceArea => ({
  clearancesCm: area.clearancesCm,
  minimumClearanceCm: patternMinimum(area),
});
export type SingleCrop = Extract<RowPattern, { kind: 'single' }>;
/** How a row of one crop is laid out, from its own settings alone. */
export const singleRowLayout = (area: PatternRowArea, crop: SingleCrop): RowLayoutArea => ({
  ...area,
  plantSpacingCm: crop.plantSpacingCm,
  minimumClearanceCm: patternMinimum(area),
  cropName: crop.plant.name,
});

/** Validate common bounds, snapshots and mulch with the established format-5 validators.
 * A mixed row's temporary single-point envelope is never stored or rendered. */
export function validateAreaPlanV6Structure(
  value: unknown,
  bed: GardenDimensions,
  t: Translator = english,
): string | null {
  if (!value || typeof value !== 'object') return t('planting.validation.invalidPlan');
  const plan = value as BedAreaPlan;
  if (plan.version !== 6 || plan.respectAreaSpacing !== false || !Array.isArray(plan.areas) || plan.areas.length > 12)
    return t('planting.validation.invalidFormat6');
  const normalized: PlainPlanArea[] = [];
  for (const area of plan.areas) {
    if (!area || typeof area !== 'object') return t('planting.validation.invalidArea');
    if (area.kind === 'rows') {
      if ('plant' in area || 'plantSpacingCm' in area) return t('planting.validation.patternSelections');
      const invalid = validateRowPattern(area.pattern, t);
      if (invalid) return invalid;
      if (
        area.occupiedPlantPositions !== undefined &&
        (!Array.isArray(area.occupiedPlantPositions) ||
          area.occupiedPlantPositions.length > 20000 ||
          !area.occupiedPlantPositions.every(validPlantPositionId) ||
          new Set(area.occupiedPlantPositions).size !== area.occupiedPlantPositions.length)
      )
        return t('planting.validation.invalidArea');
      if (
        !['width', 'length'].includes(area.rowDirection) ||
        (area.rowCount !== null &&
          (!Number.isSafeInteger(area.rowCount) || area.rowCount < 1 || area.rowCount > 20000)) ||
        !Number.isFinite(area.rowSpacingCm) ||
        area.rowSpacingCm <= 0 ||
        area.rowSpacingCm > Number.MAX_SAFE_INTEGER - 5
      )
        return t('planting.validation.rowSettings');
      const { pattern, ...common } = area;
      if (pattern.kind === 'single') normalized.push({ ...common, ...pattern, kind: 'rows' });
      else
        normalized.push({
          ...common,
          rowCount: 1,
          plantSpacingCm: Math.max(area.widthCm, area.lengthCm),
          plant: { ...pattern.entries[0].plant, borderDistanceCm: patternMinimum(area) },
        });
    } else {
      if ('pattern' in area) return t('planting.validation.onlyRows');
      normalized.push(area);
    }
  }
  return validateAreaPlan({ version: 5, respectAreaSpacing: false, areas: normalized }, bed, t);
}
