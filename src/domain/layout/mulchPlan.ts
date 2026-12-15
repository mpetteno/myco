/*
 * The mulch of a bed as it is drawn, estimated and checked: each mulched area with its layers,
 * bottom to top. It is built from the area plan and never saved by itself: the database
 * refuses a bed that carries a mulch plan. A layer keeps a snapshot of its material.
 * See docs/mulch.md, "Layers attached to an area".
 */

import type { MulchType } from '@/domain/catalogue/mulchCatalogue';
import { validMulchMeasurement, validMulchEstimateSettings } from '@/domain/catalogue/mulchCatalogue';
import { MAX_ID_LENGTH, MAX_NAME_LENGTH, MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { english } from '@/shared/i18n/i18n';
import type { TranslationKey, Translator } from '@/shared/i18n/i18n';

import { MAX_AREAS } from './areaPlan';
import type { BedBounds } from './bed';
import { GRID_SIZE_CM, isOnGridCm } from './garden';
import type { GardenDimensions } from './garden';
import { mulchEstimateSettings } from './mulchEstimate';

/** Mulch is left open in a circle of this radius around every plant. */
export const PLANT_CLEARANCE_RADIUS_CM = 5;

export const MAX_MULCH_LAYERS = 8;

/** weightPerUnit is kg/m³ for bulk mulch and kg/m² for sheet mulch. */
export type MulchLayer = {
  readonly id: string;
  readonly material: MulchType;
  readonly depthCm?: number;
  readonly weightPerUnit?: number;
};

export type MulchArea = BedBounds & {
  readonly id: string;
  readonly name: string;
  readonly layers: readonly MulchLayer[];
};

export type BedMulchPlan = { readonly version: 1; readonly areas: readonly MulchArea[] };

// The identifiers already taken by the areas and layers checked before.
type TakenIds = { readonly ids: ReadonlySet<string>; readonly layerIds: Set<string> };

export function validateMulchPlan(value: unknown, size: GardenDimensions, t: Translator = english): string | null {
  if (!value || typeof value !== 'object') return t('planting.validation.invalidMulch');
  const plan = value as BedMulchPlan;
  if (plan.version !== 1 || !Array.isArray(plan.areas) || plan.areas.length < 1 || plan.areas.length > MAX_AREAS)
    return t('planting.validation.mulchAreaLimit');
  const ids = new Set<string>(),
    layerIds = new Set<string>();
  for (const area of plan.areas) {
    const error = mulchAreaError(area, plan.areas, { ids, layerIds });
    if (error) return t(error);
    ids.add(area.id);
  }
  return mulchAreasFit(plan, size) ? null : t('planting.validation.mulchInside');
}

// The first problem of one area, its layers included. Each valid layer's id is taken as it is checked.
function mulchAreaError(
  area: MulchArea,
  areas: readonly MulchArea[],
  { ids, layerIds }: TakenIds,
): TranslationKey | null {
  if (!validAreaFields(area) || ids.has(area.id)) return 'planting.validation.mulchFields';
  if (!Array.isArray(area.layers) || area.layers.length < 1 || area.layers.length > MAX_MULCH_LAYERS)
    return 'planting.validation.mulchLayerCount';
  for (const layer of area.layers) {
    const error = layerError(layer, layerIds);
    if (error) return error;
    layerIds.add(layer.id);
  }
  if (areas.some((other) => other && ids.has(other.id) && overlap(area, other)))
    return 'planting.validation.mulchOverlap';
  return null;
}

function validAreaFields(area: MulchArea): boolean {
  return (
    !!area &&
    validId(area.id) &&
    typeof area.name === 'string' &&
    !!area.name.trim() &&
    area.name.trim().length <= MAX_NAME_LENGTH &&
    [area.xCm, area.yCm, area.widthCm, area.lengthCm].every(isOnGridCm) &&
    area.xCm >= 0 &&
    area.yCm >= 0 &&
    area.widthCm >= GRID_SIZE_CM &&
    area.lengthCm >= GRID_SIZE_CM
  );
}

function layerError(layer: MulchLayer, layerIds: ReadonlySet<string>): TranslationKey | null {
  const material = layer?.material;
  if (!layer || !validId(layer.id) || layerIds.has(layer.id) || !validMaterial(material))
    return 'planting.validation.chooseMulch';
  if (
    [material.categoryId, material.plantTypeId, material.cultivarId].some((id) => id != null && !validId(id)) ||
    (material.cultivarId != null && material.plantTypeId == null)
  )
    return 'planting.validation.livingMulch';
  const settings = mulchEstimateSettings(material);
  if (!validMulchEstimateSettings(material) || (material.estimateMode !== undefined && !settings))
    return 'mulch.invalidSettings';
  if (layer.depthCm !== undefined && (settings?.estimateMode !== 'bulk' || !validMulchMeasurement(layer.depthCm)))
    return 'mulch.invalidDepth';
  if (layer.weightPerUnit !== undefined && (!settings || !validMulchMeasurement(layer.weightPerUnit)))
    return 'mulch.invalidWeight';
  return null;
}

function validMaterial(material: MulchType | undefined): material is MulchType {
  return (
    !!material &&
    validId(material.id) &&
    typeof material.name === 'string' &&
    !!material.name.trim() &&
    material.name.trim().length <= MAX_NAME_LENGTH &&
    typeof material.notes === 'string' &&
    material.notes.length <= MAX_NOTES_LENGTH &&
    Number.isSafeInteger(material.version) &&
    material.version >= 1
  );
}

function overlap(area: BedBounds, other: BedBounds): boolean {
  return (
    area.xCm < other.xCm + other.widthCm &&
    area.xCm + area.widthCm > other.xCm &&
    area.yCm < other.yCm + other.lengthCm &&
    area.yCm + area.lengthCm > other.yCm
  );
}

function validId(id: unknown): boolean {
  return typeof id === 'string' && !!id.trim() && id.length <= MAX_ID_LENGTH;
}

const mulchAreasFit = (plan: BedMulchPlan | undefined, size: GardenDimensions) =>
  !plan ||
  plan.areas.every(
    (area) =>
      area.xCm >= 0 &&
      area.yCm >= 0 &&
      area.xCm <= size.widthCm - area.widthCm &&
      area.yCm <= size.lengthCm - area.lengthCm,
  );
