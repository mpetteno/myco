/*
 * The estimate of a mulch layer over its whole area: bulk material in litres from a depth in
 * cm, sheet material in m², each with kilograms when a weight is known (kg/m³ for bulk, kg/m²
 * for sheet). A living mulch has none. Starter weights are found by the material's name.
 * See docs/mulch.md, "Quantity estimates".
 */

import type { MulchEstimateMode, MulchType } from '@/domain/catalogue/mulchCatalogue';
import { isLivingMulch, validMulchMeasurement } from '@/domain/catalogue/mulchCatalogue';
import type { Mutable } from '@/shared/types/mutable';
import { CM2_PER_M2, formatSquareMetres } from '@/shared/units/area';
import { formatKilograms } from '@/shared/units/mass';
import { CM3_PER_LITRE, LITRES_PER_M3 } from '@/shared/units/volume';

import { compostWeightReference } from './composter';
import type { RectCm } from './geometry';
import type { MulchLayer } from './mulchPlan';

// An area's size and its layers, as the totals read them.
type MulchedArea = Pick<RectCm, 'widthCm' | 'lengthCm'> & { readonly mulch: readonly MulchLayer[] };
type ResolvedMulchSettings = { readonly estimateMode: MulchEstimateMode; readonly defaultDepthCm?: number };
type MulchUnit = 'L' | 'm²';

/** How much material a mulch layer takes, in its unit and in kilograms; null where it cannot be worked out. */
export type MulchLayerEstimate = {
  readonly unit: MulchUnit;
  readonly quantity: number | null;
  readonly weightKg: number | null;
};

const CM_PER_M = 100;

/* oxlint-disable no-magic-numbers -- measured weights, each named by its material */
// Approximate as-applied densities in kg/m³ (bulk) and sheet weights in kg/m².
const bulkDensities = new Map<string, number>([
  ['foglie', 135],
  ['leaves', 135],
  ['fieno', 64],
  ['hay', 64],
  ['paglia', 40],
  ['straw', 40],
  ["sfalci d'erba", 250],
  ['grass clippings', 250],
  ['corteccia', 205],
  ['bark', 205],
  ['compost', compostWeightReference.kilogramsPerSquareMetre / (compostWeightReference.depthCm / CM_PER_M)],
]);

const sheetWeights = new Map([
  ['cartone', 0.5],
  ['cardboard', 0.5],
  ['telo sintetico', 0.1],
  ['landscape fabric', 0.1],
]);
/* oxlint-enable no-magic-numbers */

export function defaultMulchWeightPerUnit(material: MulchType, mode: MulchEstimateMode): number | undefined {
  const name = material.name.trim().toLowerCase().replaceAll('’', "'");
  const category = name === 'telo sintetico' || name === 'landscape fabric' ? 'synthetic' : 'organic';
  if (material.categoryCode != null && material.categoryCode !== category) return;
  return (mode === 'bulk' ? bulkDensities : sheetWeights).get(name);
}

export function mulchEstimateSettings(material: MulchType): ResolvedMulchSettings | undefined {
  if (material.cropId || isLivingMulch(material)) return;
  if (material.estimateMode)
    return {
      estimateMode: material.estimateMode,
      ...(material.defaultDepthCm !== undefined && { defaultDepthCm: material.defaultDepthCm }),
    };
  // A material with no estimate mode is measured as bulk, with no default depth.
  return { estimateMode: 'bulk' };
}

export function estimateMulchLayer(
  area: Pick<RectCm, 'widthCm' | 'lengthCm'>,
  layer: MulchLayer,
): MulchLayerEstimate | undefined {
  const settings = mulchEstimateSettings(layer.material);
  if (!settings) return;
  const areaCm2 = area.widthCm * area.lengthCm;
  const weight = layer.weightPerUnit ?? defaultMulchWeightPerUnit(layer.material, settings.estimateMode);
  if (settings.estimateMode === 'sheet') {
    const quantity = areaCm2 / CM2_PER_M2;
    return { unit: 'm²', quantity, weightKg: validMulchMeasurement(weight) ? quantity * weight : null };
  }
  const depth = layer.depthCm ?? settings.defaultDepthCm;
  const quantity = validMulchMeasurement(depth) ? (areaCm2 * depth) / CM3_PER_LITRE : null;
  return {
    unit: 'L',
    quantity,
    weightKg: quantity !== null && validMulchMeasurement(weight) ? (quantity / LITRES_PER_M3) * weight : null,
  };
}

export function totalMulchEstimates(areas: readonly MulchedArea[]): (MulchLayerEstimate & {
  key: string;
  material: MulchType;
  layersWithoutDepth: number;
  layersWithoutWeight: number;
})[] {
  const totals = new Map<
    string,
    Mutable<MulchLayerEstimate> & {
      key: string;
      material: MulchType;
      layersWithoutDepth: number;
      layersWithoutWeight: number;
    }
  >();
  for (const area of areas) {
    for (const layer of area.mulch) {
      const estimate = estimateMulchLayer(area, layer);
      if (!estimate) continue;
      const key = `${layer.material.id}:${estimate.unit}`;
      const total = totals.get(key) ?? {
        key,
        material: layer.material,
        unit: estimate.unit,
        quantity: null,
        weightKg: null,
        layersWithoutDepth: 0,
        layersWithoutWeight: 0,
      };
      if (layer.material.version > total.material.version) total.material = layer.material;
      addEstimate(total, estimate);
      totals.set(key, total);
    }
  }
  return [...totals.values()];
}

export function formatMulchQuantity(quantity: number, unit: MulchUnit | 'kg', locale: string): string {
  if (unit === 'm²') return formatSquareMetres(quantity, locale);
  if (unit === 'kg') return formatKilograms(quantity, locale);
  return `${quantity.toLocaleString(locale, { maximumFractionDigits: 0 })} ${unit}`;
}

export function formatMulchEstimate({ quantity, unit, weightKg }: MulchLayerEstimate, locale: string): string {
  if (quantity === null) return '';
  const amount = formatMulchQuantity(quantity, unit, locale);
  return weightKg === null ? amount : `${amount} · ${formatMulchQuantity(weightKg, 'kg', locale)}`;
}

// Adds one layer's amounts to its material's total, counting the layers with no depth or weight.
function addEstimate(
  total: Mutable<MulchLayerEstimate> & { layersWithoutDepth: number; layersWithoutWeight: number },
  estimate: MulchLayerEstimate,
): void {
  if (estimate.quantity === null) {
    total.layersWithoutDepth++;
    return;
  }
  total.quantity = (total.quantity ?? 0) + estimate.quantity;
  if (estimate.weightKg === null) total.layersWithoutWeight++;
  else total.weightKg = (total.weightKg ?? 0) + estimate.weightKg;
}
