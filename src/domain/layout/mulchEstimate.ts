/*
 * The estimate of a mulch layer over its whole area: bulk material in litres from a depth in
 * cm, sheet material in m², each with kilograms when a weight is known (kg/m³ for bulk, kg/m²
 * for sheet). A living mulch has none. A starter weight is that of the look the catalogue gives
 * the material now, never read from its name. See docs/mulch.md, "Quantity estimates".
 */

import type { MaterialLooks, MulchEstimateMode, MulchLook, MulchType } from '@/domain/catalogue/mulchCatalogue';
import { isLivingMulch, knownByLook, validMulchMeasurement } from '@/domain/catalogue/mulchCatalogue';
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

// What an estimate counts a material in: litres for a bulk one, square metres for a sheet.
const mulchUnits = ['L', 'm²'] as const;

type MulchUnit = (typeof mulchUnits)[number];

// What an amount of mulch is written in: an estimate's unit, or kilograms for its weight.
const mulchQuantityUnits = [...mulchUnits, 'kg'] as const;

type MulchQuantityUnit = (typeof mulchQuantityUnits)[number];

/** How much material a mulch layer takes, in its unit and in kilograms; null where it cannot be worked out. */
export type MulchLayerEstimate = {
  readonly unit: MulchUnit;
  readonly quantity: number | null;
  readonly weightKg: number | null;
};

/** How much of a material the areas take, with the layers no amount or weight could be worked out for. */
export type MulchTotal = MulchLayerEstimate & {
  readonly key: string;
  readonly material: MulchType;
  readonly layersWithoutDepth: number;
  readonly layersWithoutWeight: number;
};

const CM_PER_M = 100;

// Measured weights, each named by the look it is of: approximate as-applied densities in kg/m³ of
// the looks laid in bulk.
const bulkDensities: Partial<Record<MulchLook, number>> = {
  leaves: 135,
  hay: 64,
  straw: 40,
  grass: 250,
  bark: 205,
  compost: compostWeightReference.kilogramsPerSquareMetre / (compostWeightReference.depthCm / CM_PER_M),
};

// Approximate weights in kg/m² of the looks laid as sheets.
const sheetWeights: Partial<Record<MulchLook, number>> = { cardboard: 0.5, fabric: 0.1 };

/**
 * The starter weight of a material, in kg/m³ in bulk and in kg/m² as a sheet: that of its `look`,
 * and none for `other`. What a material is comes first, as in the drawings: compost by its role is
 * weighed as compost, and the cuttings of a green manure have none. Fabric is weighed in the
 * synthetic category alone, and the other looks in the organic one.
 */
export function defaultMulchWeightPerUnit(
  material: MulchType,
  mode: MulchEstimateMode,
  look: MulchLook = 'other',
): number | undefined {
  const weighedAs = weighedLook(material, look);
  const category = weighedAs === 'fabric' ? 'synthetic' : 'organic';
  if (material.categoryCode != null && material.categoryCode !== category) return undefined;
  return (mode === 'bulk' ? bulkDensities : sheetWeights)[weighedAs];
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

/**
 * How much material a layer takes over the whole area. A layer with no weight of its own is
 * weighed by the look the catalogue's `looks` give its material; one they do not name, as while
 * they are read or once it has left the catalogue, has no starter weight.
 */
export function estimateMulchLayer(
  area: Pick<RectCm, 'widthCm' | 'lengthCm'>,
  layer: MulchLayer,
  looks: MaterialLooks,
): MulchLayerEstimate | undefined {
  const { material } = layer;
  const settings = mulchEstimateSettings(material);
  if (!settings) return;
  const areaCm2 = area.widthCm * area.lengthCm;
  const weight =
    layer.weightPerUnit ?? defaultMulchWeightPerUnit(material, settings.estimateMode, looks.get(material.id));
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

/** How much of each material the areas take, a bulk one apart from a sheet; `looks` are the catalogue's, for the starter weights. */
export function totalMulchEstimates(areas: readonly MulchedArea[], looks: MaterialLooks): MulchTotal[] {
  const totals = new Map<string, Mutable<MulchTotal>>();
  for (const area of areas) {
    for (const layer of area.mulch) {
      const estimate = estimateMulchLayer(area, layer, looks);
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

export function formatMulchQuantity(quantity: number, unit: MulchQuantityUnit, locale: string): string {
  if (unit === 'm²') return formatSquareMetres(quantity, locale);
  if (unit === 'kg') return formatKilograms(quantity, locale);
  return `${quantity.toLocaleString(locale, { maximumFractionDigits: 0 })} ${unit}`;
}

export function formatMulchEstimate({ quantity, unit, weightKg }: MulchLayerEstimate, locale: string): string {
  if (quantity === null) return '';
  const amount = formatMulchQuantity(quantity, unit, locale);
  return weightKg === null ? amount : `${amount} · ${formatMulchQuantity(weightKg, 'kg', locale)}`;
}

// The look a material is weighed as: compost by its role as compost, and a material known by what
// it is, not by its look, as none.
function weighedLook(material: MulchType, look: MulchLook): MulchLook {
  if (material.role === 'compost') return 'compost';
  return knownByLook(material) ? look : 'other';
}

// Adds one layer's amounts to its material's total, counting the layers with no depth or weight.
function addEstimate(total: Mutable<MulchTotal>, estimate: MulchLayerEstimate): void {
  if (estimate.quantity === null) {
    total.layersWithoutDepth++;
    return;
  }
  total.quantity = (total.quantity ?? 0) + estimate.quantity;
  if (estimate.weightKg === null) total.layersWithoutWeight++;
  else total.weightKg = (total.weightKg ?? 0) + estimate.weightKg;
}
