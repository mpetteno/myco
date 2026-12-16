/*
 * What a plan must satisfy to be saved: its own fields, each area and what it holds, and
 * rows that fit. Drawing a plan goes through the same checks, so a plan that can be saved
 * can always be drawn. See docs/areas.md.
 */

import { MAX_MIXTURE_COMPONENTS, PERCENTAGE_TOLERANCE } from '@/domain/catalogue/seedMixture';
import type { SeedMixtureSnapshot } from '@/domain/catalogue/seedMixture';
import { MAX_ID_LENGTH, MAX_NAME_LENGTH, MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { english } from '@/shared/i18n/i18n';
import type { Translator } from '@/shared/i18n/i18n';
import { FULL_PERCENT } from '@/shared/units/percent';

import { AREA_PLAN_FORMAT, areasFit, MAX_AREAS, MAX_SOWING_DENSITY, rowAreas, rowClearances } from './areaPlan';
import type { BedAreaPlan, BroadcastArea, PatternRowArea, PlanArea } from './areaPlan';
import { bedsOverlap } from './bed';
import { GRID_SIZE_CM, isOnGridCm } from './garden';
import type { GardenDimensions } from './garden';
import { MAX_MULCH_LAYERS, validateMulchPlan } from './mulchPlan';
import { layoutRowAreas } from './patternLayout';
import type { PatternRowLayout } from './patternLayout';
import { validateClearances } from './plantClearances';
import { MAX_AREA_ROWS, MAX_PREVIEW_PLANTS, validPlantSnapshot } from './plantingPlan';
import { patternComponents, validPlantPositionId, validateRowPattern } from './rowPattern';

// The areas already checked and the mulch layers they hold: what a later area must not repeat or overlap.
// What a plan check has accepted so far; it grows as each area passes.
type Checked = { areas: PlanArea[]; layerIds: Set<string> };

/** A plan that can be saved, with its row areas and how each is laid out. */
export type CheckedAreaPlan =
  | { readonly error: string }
  | { readonly error: null; readonly rows: readonly PatternRowArea[]; readonly layouts: readonly PatternRowLayout[] };

/** Checks a plan and lays out its rows: the one path that saving and drawing both take. */
export function checkAreaPlan(value: unknown, bed: GardenDimensions, t: Translator = english): CheckedAreaPlan {
  const invalid = validateAreaPlanFields(value, bed, t);
  if (invalid) return { error: invalid };
  const rows = rowAreas(value as BedAreaPlan);
  const { layouts, error } = layoutRowAreas(rows, t);
  return error ? { error } : { error: null, rows, layouts };
}

/** Why a plan cannot be saved, or null when it can. */
export function validateAreaPlan(value: unknown, bed: GardenDimensions, t: Translator = english): string | null {
  return checkAreaPlan(value, bed, t).error;
}

function validateRow(area: PatternRowArea, t: Translator): string | null {
  const invalid = validateRowPattern(area.pattern, t);
  if (invalid) return invalid;
  const occupied = area.occupiedPlantPositions;
  // A planted position's middle number names a crop of the pattern, counted from 0.
  const crops = patternComponents(area.pattern).length;
  if (
    occupied !== undefined &&
    (!Array.isArray(occupied) ||
      occupied.length > MAX_PREVIEW_PLANTS ||
      !occupied.every((position) => validPlantPositionId(position) && Number(position.split(':')[1]) < crops) ||
      new Set(occupied).size !== occupied.length)
  )
    return t('planting.validation.invalidArea');
  if (
    !['width', 'length'].includes(area.rowDirection) ||
    (area.rowCount !== null &&
      (!Number.isSafeInteger(area.rowCount) || area.rowCount < 1 || area.rowCount > MAX_AREA_ROWS)) ||
    !Number.isFinite(area.rowSpacingCm) ||
    area.rowSpacingCm <= 0 ||
    area.rowSpacingCm > Number.MAX_SAFE_INTEGER - GRID_SIZE_CM
  )
    return t('planting.validation.rowSettings');
  return null;
}

function validAreaFields(area: PlanArea): boolean {
  return (
    typeof area.id === 'string' &&
    area.id.trim().length > 0 &&
    area.id.length <= MAX_ID_LENGTH &&
    typeof area.name === 'string' &&
    area.name.length <= MAX_NAME_LENGTH &&
    ['crop', 'green_manure'].includes(area.purpose) &&
    ['rows', 'broadcast', 'unplanted'].includes(area.kind) &&
    [area.xCm, area.yCm, area.widthCm, area.lengthCm].every(isOnGridCm) &&
    area.xCm >= 0 &&
    area.yCm >= 0 &&
    area.widthCm >= GRID_SIZE_CM &&
    area.lengthCm >= GRID_SIZE_CM
  );
}

// What an area of this kind may be used for: rows grow a crop, green manure is a sown mixture.
function validateAreaUse(area: PlanArea, t: Translator): string | null {
  if (area.kind === 'unplanted' && (area.prepared !== true || area.purpose !== 'crop'))
    return t('planting.validation.chooseMethod');
  if (area.kind === 'rows' && area.purpose !== 'crop') return t('planting.validation.rowsPurpose');
  if ('clearancesCm' in area && area.clearancesCm !== undefined && area.kind !== 'rows')
    return t('planting.validation.clearanceFormat');
  if (
    area.purpose === 'green_manure' &&
    (area.kind !== 'broadcast' || area.sowing?.kind !== 'mixture' || !area.sowing.mixture?.id)
  )
    return t('planting.validation.greenMixture');
  if (area.kind !== 'broadcast') return null;
  if (area.purpose === 'crop' && (area.sowing?.kind !== 'crop' || !area.sowing.plant?.id))
    return t('planting.validation.harvestCrop');
  return area.densityUnit === 'g_m2' ? null : t('planting.validation.broadcastUnit');
}

// The mulch of one area. Layer identifiers are unique in the whole plan, so `layerIds` collects them.
function validateAreaMulch(area: PlanArea, layerIds: Set<string>, bed: GardenDimensions, t: Translator): string | null {
  if (!Array.isArray(area.mulch) || area.mulch.length > MAX_MULCH_LAYERS) return t('planting.validation.layerLimit');
  if (!area.mulch.length) return null;
  const { id, xCm, yCm, widthCm, lengthCm } = area;
  const mulchArea = { id, name: area.name.trim() || 'Area', xCm, yCm, widthCm, lengthCm, layers: area.mulch };
  const error = validateMulchPlan({ version: 1, areas: [mulchArea] }, bed, t);
  if (error) return error;
  for (const layer of area.mulch) {
    if (layerIds.has(layer.id)) return t('planting.validation.layerIds');
    layerIds.add(layer.id);
  }
  return null;
}

function validateMixture(mixture: SeedMixtureSnapshot, t: Translator): string | null {
  if (
    !mixture ||
    typeof mixture.id !== 'string' ||
    !mixture.id.trim() ||
    mixture.id.length > MAX_ID_LENGTH ||
    typeof mixture.name !== 'string' ||
    !mixture.name.trim() ||
    mixture.name.length > MAX_NAME_LENGTH ||
    typeof mixture.notes !== 'string' ||
    mixture.notes.length > MAX_NOTES_LENGTH ||
    !Number.isSafeInteger(mixture.version) ||
    mixture.version < 1 ||
    !Array.isArray(mixture.components) ||
    !mixture.components.length ||
    mixture.components.length > MAX_MIXTURE_COMPONENTS
  )
    return t('planting.validation.invalidMixture');
  const crops = new Set<string>();
  for (const component of mixture.components) {
    if (
      !component ||
      !validPlantSnapshot(component.plant) ||
      !Number.isFinite(component.percentage) ||
      component.percentage <= 0 ||
      component.percentage > FULL_PERCENT
    )
      return t('planting.validation.invalidComponent');
    const crop = `${component.plant.id}:${component.plant.cultivarId ?? ''}`;
    if (crops.has(crop)) return t('planting.validation.uniqueComponents');
    crops.add(crop);
  }
  const total = mixture.components.reduce((sum, item) => sum + item.percentage, 0);
  return Math.abs(total - FULL_PERCENT) > PERCENTAGE_TOLERANCE ? t('planting.validation.percentages') : null;
}

function validateSowing(area: BroadcastArea, t: Translator): string | null {
  if (!Number.isFinite(area.density) || area.density <= 0 || area.density > MAX_SOWING_DENSITY)
    return t('planting.validation.density');
  // The purpose has already settled which of the two an area sows.
  if (area.sowing.kind === 'mixture') return validateMixture(area.sowing.mixture, t);
  return validPlantSnapshot(area.sowing.plant) ? null : t('planting.validation.broadcastCrop');
}

function validateArea(area: PlanArea, checked: Checked, bed: GardenDimensions, t: Translator): string | null {
  if (!area || typeof area !== 'object') return t('planting.validation.invalidArea');
  const holding = area.kind === 'rows' ? validateRow(area, t) : null;
  if (holding) return holding;
  if (area.kind !== 'rows' && 'pattern' in area) return t('planting.validation.onlyRows');
  if (!validAreaFields(area) || checked.areas.some((other) => other.id === area.id))
    return t('planting.validation.areaFields');
  const use = validateAreaUse(area, t);
  if (use) return use;
  if (checked.areas.some((other) => bedsOverlap(area, other))) return t('planting.validation.areaOverlap');
  return (
    validateAreaMulch(area, checked.layerIds, bed, t) ?? (area.kind === 'broadcast' ? validateSowing(area, t) : null)
  );
}

// Everything about a plan that can be checked without laying out its rows.
function validateAreaPlanFields(value: unknown, bed: GardenDimensions, t: Translator): string | null {
  const plan = value as BedAreaPlan;
  if (
    !value ||
    typeof value !== 'object' ||
    plan.version !== AREA_PLAN_FORMAT ||
    plan.respectAreaSpacing !== false ||
    !Array.isArray(plan.areas) ||
    plan.areas.length > MAX_AREAS
  )
    return t('planting.validation.invalidPlan');
  const checked: Checked = { areas: [], layerIds: new Set() };
  for (const area of plan.areas) {
    const error = validateArea(area, checked, bed, t);
    if (error) return error;
    checked.areas.push(area);
  }
  if (!areasFit(plan, bed)) return t('planting.validation.areaInside');
  for (const area of rowAreas(plan)) {
    const error = validateClearances(rowClearances(area), t);
    if (error) return error;
  }
  return null;
}
