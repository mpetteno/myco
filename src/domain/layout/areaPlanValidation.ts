/*
 * What a plan must satisfy to be saved: its own fields, each area and what it holds, and
 * rows that fit. Drawing a plan goes through the same checks, so a plan that can be saved
 * can always be drawn. See docs/areas.md.
 */

import { MAX_MIXTURE_COMPONENTS, PERCENTAGE_TOLERANCE } from '@/domain/catalogue/seedMixture';
import type { SeedMixtureSnapshot } from '@/domain/catalogue/seedMixture';
import { MAX_ID_LENGTH, MAX_NAME_LENGTH, MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import type { Message } from '@/shared/i18n/i18n';
import { hasOnlyFields } from '@/shared/types/hasOnlyFields';
import type { FieldsOf } from '@/shared/types/hasOnlyFields';
import { isObject } from '@/shared/types/isObject';
import { FULL_PERCENT } from '@/shared/units/percent';

import { AREA_PLAN_FORMAT, areasFit, MAX_SOWING_DENSITY_G_PER_M2, rowAreas, rowClearanceSettings } from './areaPlan';
import type { AreaPlan, BroadcastArea, PatternRowArea, PlanArea, UnplantedArea } from './areaPlan';
import { MAX_AREA_ROWS, MAX_PLANTS_PER_BED } from './areaRows';
import { cropSelectionKey, validCropSnapshot } from './cropSnapshot';
import { GRID_SIZE_CM, isOnGridCm } from './garden';
import type { SizeCm } from './garden';
import { contains, overlaps } from './geometry';
import { MAX_MULCH_LAYERS, validateMulchLayers } from './mulchPlan';
import { layoutRowAreas } from './patternLayout';
import type { PatternRowLayout } from './patternLayout';
import { validateClearances } from './plantClearances';
import { validMaxPlants } from './plantLimit';
import { patternComponents, validPlantPositionId, validateRowPattern } from './rowPattern';

type CommonField = keyof PatternRowArea & keyof BroadcastArea & keyof UnplantedArea;

const commonFields: Readonly<Record<CommonField, true>> = {
  id: true,
  name: true,
  kind: true,
  purpose: true,
  mulch: true,
  xCm: true,
  yCm: true,
  widthCm: true,
  lengthCm: true,
};

// The fields of an area of each kind, as the database's valid_area_plans lists them.
const areaFields: { readonly [Kind in PlanArea['kind']]: FieldsOf<Extract<PlanArea, { readonly kind: Kind }>> } = {
  rows: {
    ...commonFields,
    rowDirection: true,
    rowCount: true,
    rowSpacingCm: true,
    pattern: true,
    maxPlants: true,
    clearancesCm: true,
    occupiedPlantPositions: true,
  },
  broadcast: { ...commonFields, sowing: true, density: true, densityUnit: true },
  unplanted: { ...commonFields, prepared: true },
};

// The areas already checked and the mulch layers they hold, what a later area must not repeat or
// overlap; it grows as each area passes. The bed is the one the plan is checked for.
type Checked = { areas: PlanArea[]; layerIds: Set<string>; readonly bed: SizeCm };

// A plan's fields checked: why they fail, or the plan they make.
type CheckedFields = { readonly error: Message } | { readonly error: null; readonly plan: AreaPlan };

/** A plan that can be saved, with its row areas and how each is laid out. */
export type CheckedAreaPlan =
  | { readonly error: Message }
  | { readonly error: null; readonly rows: readonly PatternRowArea[]; readonly layouts: readonly PatternRowLayout[] };

/** Checks a plan and lays out its rows: the one path that saving and drawing both take. */
export function checkAreaPlan(value: unknown, bed: SizeCm): CheckedAreaPlan {
  const fields = checkAreaPlanFields(value, bed);
  if (fields.error) return { error: fields.error };
  const rows = rowAreas(fields.plan);
  const { layouts, error } = layoutRowAreas(rows);
  return error ? { error } : { error: null, rows, layouts };
}

/** Why a plan cannot be saved, or null when it can. */
export function validateAreaPlan(value: unknown, bed: SizeCm): Message | null {
  return checkAreaPlan(value, bed).error;
}

function validateRow(area: PatternRowArea): Message | null {
  const invalid = validateRowPattern(area.pattern);
  if (invalid) return invalid;
  const occupied = area.occupiedPlantPositions;
  // A planted position's middle number names a crop of the pattern, counted from 0.
  const crops = patternComponents(area.pattern).length;
  if (
    occupied !== undefined &&
    (!Array.isArray(occupied) ||
      occupied.length > MAX_PLANTS_PER_BED ||
      !occupied.every((position) => validPlantPositionId(position) && Number(position.split(':')[1]) < crops) ||
      new Set(occupied).size !== occupied.length)
  )
    return { key: 'planting.validation.invalidArea' };
  if (
    !['width', 'length'].includes(area.rowDirection) ||
    (area.rowCount !== null &&
      (!Number.isSafeInteger(area.rowCount) || area.rowCount < 1 || area.rowCount > MAX_AREA_ROWS)) ||
    !Number.isFinite(area.rowSpacingCm) ||
    area.rowSpacingCm <= 0 ||
    area.rowSpacingCm > Number.MAX_SAFE_INTEGER - GRID_SIZE_CM
  )
    return { key: 'planting.validation.rowSettings' };
  return validMaxPlants(area) ? null : { key: 'planting.validation.maxPlants' };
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
function validateAreaUse(area: PlanArea): Message | null {
  if (area.kind === 'unplanted' && (area.prepared !== true || area.purpose !== 'crop'))
    return { key: 'planting.validation.chooseMethod' };
  if (area.kind === 'rows' && area.purpose !== 'crop') return { key: 'planting.validation.rowsPurpose' };
  if ('clearancesCm' in area && area.clearancesCm !== undefined && area.kind !== 'rows')
    return { key: 'planting.validation.clearanceFormat' };
  if (
    area.purpose === 'green_manure' &&
    (area.kind !== 'broadcast' || area.sowing?.kind !== 'mixture' || !area.sowing.mixture?.id)
  )
    return { key: 'planting.validation.greenMixture' };
  if (area.kind !== 'broadcast') return null;
  if (area.purpose === 'crop' && (area.sowing?.kind !== 'crop' || !area.sowing.crop?.id))
    return { key: 'planting.validation.harvestCrop' };
  return area.densityUnit === 'g_m2' ? null : { key: 'planting.validation.broadcastUnit' };
}

// A field no area of this kind has would be kept with the garden, and read by nobody.
function hasUnknownField(area: PlanArea): boolean {
  if (!hasOnlyFields(area, areaFields[area.kind])) return true;
  return area.kind === 'broadcast' && !hasOnlyFields(area.sowing, { kind: true, [area.sowing.kind]: true });
}

// The mulch of one area. Layer identifiers are unique in the whole plan, so `layerIds` collects them.
// Mulch past the bed's edge is refused after its own layers and before an id an earlier area took,
// where the mulch's own fit check stood, as an area outside the bed.
function validateAreaMulch(area: PlanArea, { layerIds, bed }: Checked): Message | null {
  if (!Array.isArray(area.mulch) || area.mulch.length > MAX_MULCH_LAYERS)
    return { key: 'planting.validation.layerLimit' };
  const error =
    area.mulch.length && !contains(bed, area)
      ? (validateMulchLayers(area.mulch, new Set()) ?? { key: 'planting.validation.areaInside' })
      : validateMulchLayers(area.mulch, layerIds);
  if (error) return error;
  for (const layer of area.mulch) layerIds.add(layer.id);
  return null;
}

function validateMixture(mixture: SeedMixtureSnapshot): Message | null {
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
    return { key: 'planting.validation.invalidMixture' };
  const crops = new Set<string>();
  for (const component of mixture.components) {
    if (
      !component ||
      !validCropSnapshot(component.crop) ||
      !Number.isFinite(component.percentage) ||
      component.percentage <= 0 ||
      component.percentage > FULL_PERCENT
    )
      return { key: 'planting.validation.invalidComponent' };
    const crop = cropSelectionKey(component.crop);
    if (crops.has(crop)) return { key: 'planting.validation.uniqueComponents' };
    crops.add(crop);
  }
  const total = mixture.components.reduce((sum, item) => sum + item.percentage, 0);
  return Math.abs(total - FULL_PERCENT) > PERCENTAGE_TOLERANCE ? { key: 'planting.validation.percentages' } : null;
}

function validateSowing(area: BroadcastArea): Message | null {
  if (!Number.isFinite(area.density) || area.density <= 0 || area.density > MAX_SOWING_DENSITY_G_PER_M2)
    return { key: 'planting.validation.density' };
  // The purpose has already settled which of the two an area sows.
  if (area.sowing.kind === 'mixture') return validateMixture(area.sowing.mixture);
  return validCropSnapshot(area.sowing.crop) ? null : { key: 'planting.validation.broadcastCrop' };
}

function validateArea(area: PlanArea, checked: Checked): Message | null {
  if (!area || typeof area !== 'object') return { key: 'planting.validation.invalidArea' };
  const rowError = area.kind === 'rows' ? validateRow(area) : null;
  if (rowError) return rowError;
  if (area.kind !== 'rows' && 'pattern' in area) return { key: 'planting.validation.onlyRows' };
  if (!validAreaFields(area) || checked.areas.some((other) => other.id === area.id))
    return { key: 'planting.validation.areaFields' };
  const useError = validateAreaUse(area);
  if (useError) return useError;
  if (hasUnknownField(area)) return { key: 'planting.validation.areaFields' };
  if (checked.areas.some((other) => overlaps(area, other))) return { key: 'planting.validation.areaOverlap' };
  return validateAreaMulch(area, checked) ?? (area.kind === 'broadcast' ? validateSowing(area) : null);
}

// Everything about a plan that can be checked without laying out its rows, and the plan once it passes.
function checkAreaPlanFields(value: unknown, bed: SizeCm): CheckedFields {
  if (!isObject(value)) return { error: { key: 'planting.validation.invalidPlan' } };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the checks below read each field as the plan's before using it, and the plan is handed on only once all of them pass
  const plan = value as AreaPlan;
  if (plan.version !== AREA_PLAN_FORMAT || plan.respectAreaSpacing !== false || !Array.isArray(plan.areas))
    return { error: { key: 'planting.validation.invalidPlan' } };
  const checked: Checked = { areas: [], layerIds: new Set(), bed };
  for (const area of plan.areas) {
    const error = validateArea(area, checked);
    if (error) return { error };
    checked.areas.push(area);
  }
  if (!areasFit(plan, bed)) return { error: { key: 'planting.validation.areaInside' } };
  for (const area of rowAreas(plan)) {
    const error = validateClearances(rowClearanceSettings(area));
    if (error) return { error };
  }
  return { error: null, plan };
}
