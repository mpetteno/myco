/*
 * The mulch of an area: its layers, bottom to top, each with a snapshot of its material, saved
 * in the area's `mulch`. An area's layers are checked here; the drawing, the estimate and the
 * work read them from the areas that have any (`mulchedAreas`). See docs/mulch.md, "Layers
 * attached to an area".
 */

import type { MulchType } from '@/domain/catalogue/mulchCatalogue';
import { validMulchMeasurement, validMulchEstimateSettings } from '@/domain/catalogue/mulchCatalogue';
import { MAX_ID_LENGTH, MAX_NAME_LENGTH, MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import type { Message, TranslationKey } from '@/shared/i18n/i18n';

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

/** The first problem of an area's layers, bottom to top, then a layer id an earlier area took; null when there is none. */
export function validateMulchLayers(layers: readonly MulchLayer[], taken: ReadonlySet<string>): Message | null {
  const own = new Set<string>();
  for (const layer of layers) {
    const error = layerError(layer, own);
    if (error) return { key: error };
    own.add(layer.id);
  }
  return layers.some((layer) => taken.has(layer.id)) ? { key: 'planting.validation.layerIds' } : null;
}

// The first problem of one layer: a duplicate of a layer before it, its material, then its amounts.
function layerError(layer: MulchLayer, layerIds: ReadonlySet<string>): TranslationKey | null {
  const material = layer?.material;
  if (!layer || !validId(layer.id) || layerIds.has(layer.id) || !validMaterial(material))
    return 'planting.validation.chooseMulch';
  if (
    [material.categoryId, material.cropId, material.cultivarId].some((id) => id != null && !validId(id)) ||
    (material.cultivarId != null && material.cropId == null)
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

function validId(id: unknown): boolean {
  return typeof id === 'string' && !!id.trim() && id.length <= MAX_ID_LENGTH;
}
