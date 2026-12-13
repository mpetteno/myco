import { english } from '../../shared/i18n/i18n';
import type { Translator } from '../../shared/i18n/i18n';
import type { GardenDimensions } from '../garden/garden';
import type { GroundWork } from '../ground-work/groundWork';
import type { RowDirection } from '../planting/plantingPlan';
import type { RowPattern } from '../planting/rowPattern';
import { patternComponents, validPlantPositionId, validateRowPattern } from '../planting/rowPattern';
import type { BroadcastArea, RowArea, BedAreaPlan, LegacyPlanArea, UnplantedArea } from './areaPlan';
import { validateAreaPlan } from './areaPlan';

export type PatternRowArea = Omit<RowArea, 'plant' | 'plantSpacingCm' | 'rowDirection' | 'rowCount'> & {
  rowDirection: RowDirection;
  rowCount: number | null;
  pattern: RowPattern;
  pendingTransplantCropKeys?: string[];
  occupiedPlantPositions?: string[];
};
export type BedAreaPlanV6 = {
  version: 6;
  respectAreaSpacing: false;
  groundWork?: GroundWork[];
  areas: (PatternRowArea | BroadcastArea | UnplantedArea)[];
};
export type VersionedAreaPlan = BedAreaPlan | BedAreaPlanV6;

/** Explicit upgrade for a future pattern edit. Merely opening a plan must not call this. */
export function upgradeAreaPlanToV6(plan: BedAreaPlan, bed: GardenDimensions): BedAreaPlanV6 {
  const error = validateAreaPlan(plan, bed);
  if (error || plan.version !== 5)
    throw new Error(error ?? 'Convert legacy planting to format 5 before adding a pattern.');
  return {
    version: 6,
    respectAreaSpacing: false,
    areas: structuredClone(plan.areas).map((area) => {
      if (area.kind !== 'rows') return area;
      if ('pattern' in area) return area;
      const { plant, plantSpacingCm, ...common } = area;
      return {
        ...common,
        rowDirection: area.rowDirection!,
        rowCount: area.rowCount!,
        pattern: { kind: 'single' as const, plant, plantSpacingCm },
      };
    }),
  };
}

export function patternMinimum(area: PatternRowArea): number {
  return Math.max(...patternComponents(area.pattern).map((entry) => entry.plant.borderDistanceCm ?? 15));
}

/** Validate common bounds, snapshots and mulch with the established format-5 validators.
 * A mixed row's temporary single-point envelope is never stored or rendered. */
export function validateAreaPlanV6Structure(
  value: unknown,
  bed: GardenDimensions,
  t: Translator = english,
): string | null {
  if (!value || typeof value !== 'object') return t('planting.validation.invalidPlan');
  const plan = value as BedAreaPlanV6;
  if (plan.version !== 6 || plan.respectAreaSpacing !== false || !Array.isArray(plan.areas) || plan.areas.length > 12)
    return t('planting.validation.invalidFormat6');
  const normalized: LegacyPlanArea[] = [];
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

export function copyAreaPlanV6(plan: BedAreaPlanV6): BedAreaPlanV6 {
  const copy = structuredClone(plan);
  for (const area of copy.areas) {
    area.id = crypto.randomUUID();
    for (const layer of area.mulch) layer.id = crypto.randomUUID();
    if (area.kind === 'rows' && area.pattern.kind !== 'single')
      for (const entry of area.pattern.entries) entry.id = crypto.randomUUID();
  }
  return copy;
}

/** Draft conversion also preserves incomplete fields for correction and Undo. */
export function patternDraft(plan: BedAreaPlan): BedAreaPlan {
  if (plan.version === 6 && plan.areas.every((area) => area.kind !== 'rows' || 'pattern' in area)) return plan;
  return {
    ...plan,
    version: 6,
    respectAreaSpacing: false,
    areas: plan.areas.map((area) => {
      if (area.kind !== 'rows' || 'pattern' in area) return area;
      const { plant, plantSpacingCm, ...common } = area;
      return {
        ...common,
        rowDirection: area.rowDirection ?? 'length',
        rowCount: area.rowCount ?? null,
        pattern: { kind: 'single' as const, plant, plantSpacingCm },
      };
    }),
  };
}
