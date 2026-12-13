import type { BedBounds } from '@/features/beds/bed';
import type { GardenDimensions } from '@/features/garden/garden';
import type { MulchType } from '@/features/mulch-catalogue/mulchCatalogue';
import { validMulchMeasurement, validMulchEstimateSettings } from '@/features/mulch-catalogue/mulchCatalogue';
import { english } from '@/shared/i18n/i18n';
import type { Translator } from '@/shared/i18n/i18n';

import { mulchEstimateSettings } from './mulchEstimate';

export const PLANT_CLEARANCE_RADIUS_CM = 5;
export const MAX_MULCH_AREAS = 12;
export const MAX_MULCH_LAYERS = 8;
// weightPerUnit is kg/m³ for bulk mulch and kg/m² for sheet mulch.
export type MulchLayer = { id: string; material: MulchType; depthCm?: number; weightPerUnit?: number };
export type MulchArea = BedBounds & { id: string; name: string; layers: MulchLayer[] };
export type BedMulchPlan = { version: 1; areas: MulchArea[] };

const mulchAreasFit = (plan: BedMulchPlan | undefined, size: GardenDimensions) =>
  !plan ||
  plan.areas.every(
    (area) =>
      area.xCm >= 0 &&
      area.yCm >= 0 &&
      area.xCm <= size.widthCm - area.widthCm &&
      area.yCm <= size.lengthCm - area.lengthCm,
  );

export function validateMulchPlan(value: unknown, size: GardenDimensions, t: Translator = english): string | null {
  if (!value || typeof value !== 'object') return t('planting.validation.invalidMulch');
  const plan = value as BedMulchPlan;
  if (plan.version !== 1 || !Array.isArray(plan.areas) || plan.areas.length < 1 || plan.areas.length > MAX_MULCH_AREAS)
    return t('planting.validation.mulchAreaLimit');
  const ids = new Set<string>(),
    layerIds = new Set<string>();
  const validId = (id: unknown) => typeof id === 'string' && !!id.trim() && id.length <= 128;
  for (const area of plan.areas) {
    if (
      !area ||
      !validId(area.id) ||
      ids.has(area.id) ||
      typeof area.name !== 'string' ||
      !area.name.trim() ||
      area.name.trim().length > 100 ||
      ![area.xCm, area.yCm, area.widthCm, area.lengthCm].every((n) => Number.isSafeInteger(n) && n % 5 === 0) ||
      area.xCm < 0 ||
      area.yCm < 0 ||
      area.widthCm < 5 ||
      area.lengthCm < 5
    )
      return t('planting.validation.mulchFields');
    if (!Array.isArray(area.layers) || area.layers.length < 1 || area.layers.length > MAX_MULCH_LAYERS)
      return t('planting.validation.mulchLayerCount');
    for (const layer of area.layers) {
      const material = layer?.material;
      if (
        !layer ||
        !validId(layer.id) ||
        layerIds.has(layer.id) ||
        !material ||
        !validId(material.id) ||
        typeof material.name !== 'string' ||
        !material.name.trim() ||
        material.name.trim().length > 100 ||
        typeof material.notes !== 'string' ||
        material.notes.length > 2000 ||
        !Number.isSafeInteger(material.version) ||
        material.version < 1
      )
        return t('planting.validation.chooseMulch');
      if (
        [material.categoryId, material.plantTypeId, material.cultivarId].some((id) => id != null && !validId(id)) ||
        (material.cultivarId != null && material.plantTypeId == null)
      )
        return t('planting.validation.livingMulch');
      const settings = mulchEstimateSettings(material);
      if (!validMulchEstimateSettings(material) || (material.estimateMode !== undefined && !settings))
        return t('mulch.invalidSettings');
      if (layer.depthCm !== undefined && (settings?.estimateMode !== 'bulk' || !validMulchMeasurement(layer.depthCm)))
        return t('mulch.invalidDepth');
      if (layer.weightPerUnit !== undefined && (!settings || !validMulchMeasurement(layer.weightPerUnit)))
        return t('mulch.invalidWeight');
      layerIds.add(layer.id);
    }
    if (
      plan.areas.some(
        (other) =>
          other &&
          ids.has(other.id) &&
          area.xCm < other.xCm + other.widthCm &&
          area.xCm + area.widthCm > other.xCm &&
          area.yCm < other.yCm + other.lengthCm &&
          area.yCm + area.lengthCm > other.yCm,
      )
    )
      return t('planting.validation.mulchOverlap');
    ids.add(area.id);
  }
  return mulchAreasFit(plan, size) ? null : t('planting.validation.mulchInside');
}
