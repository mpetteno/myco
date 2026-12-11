import { formatSquareMetres } from '../../shared/units/area';
import type { BedBounds } from '../beds/bed';
import { compostWeightReference } from '../composters/composter';
import type { MulchEstimateMode, MulchType } from '../mulch-catalogue/mulchCatalogue';
import { isLivingMulch, validMulchMeasurement } from '../mulch-catalogue/mulchCatalogue';
import type { MulchArea, MulchLayer } from './mulchPlan';

type Settings = { estimateMode: MulchEstimateMode; defaultDepthCm?: number };
type Unit = 'L' | 'm²';
type Estimate = { unit: Unit; quantity: number | null; weightKg: number | null };

// Keep the migration's starter settings available to snapshots saved before estimating fields existed.
const legacyStarterSettings = new Map<string, Settings>([
  ['leaves', { estimateMode: 'bulk', defaultDepthCm: 5 }],
  ['fieno', { estimateMode: 'bulk', defaultDepthCm: 5 }],
  ['paglia', { estimateMode: 'bulk', defaultDepthCm: 5 }],
  ["sfalci d'erba", { estimateMode: 'bulk', defaultDepthCm: 0.5 }],
  ['corteccia', { estimateMode: 'bulk', defaultDepthCm: 8 }],
  ['compost', { estimateMode: 'bulk', defaultDepthCm: 3 }],
  ['cartone', { estimateMode: 'sheet' }],
  ['telo sintetico', { estimateMode: 'sheet' }],
]);

// Approximate as-applied densities in kg/m³ (bulk) and sheet weights in kg/m².
const bulkDensities = new Map<string, number>([
  ['leaves', 135],
  ['fieno', 64], ['hay', 64],
  ['paglia', 40], ['straw', 40],
  ["sfalci d'erba", 250], ['grass clippings', 250],
  ['corteccia', 205], ['bark', 205],
  ['compost', compostWeightReference.kilogramsPerSquareMetre / (compostWeightReference.depthCm / 100)],
]);
const sheetWeights = new Map([
  ['cartone', 0.5], ['cardboard', 0.5],
  ['telo sintetico', 0.1], ['landscape fabric', 0.1],
]);

export function defaultMulchWeightPerUnit(material: MulchType, mode: MulchEstimateMode) {
  const name = material.name.trim().toLowerCase().replaceAll('’', "'");
  const category = name === 'telo sintetico' || name === 'landscape fabric' ? 'synthetic' : 'organic';
  if (material.categoryCode != null && material.categoryCode !== category) return;
  return (mode === 'bulk' ? bulkDensities : sheetWeights).get(name);
}

export function mulchEstimateSettings(material: MulchType): Settings | undefined {
  if (material.plantTypeId || isLivingMulch(material)) return;
  if (material.estimateMode) return {
    estimateMode: material.estimateMode,
    ...(material.defaultDepthCm !== undefined && { defaultDepthCm: material.defaultDepthCm }),
  };
  const name = material.name.trim().toLowerCase();
  const starterCategory = name === 'telo sintetico' ? 'synthetic' : 'organic';
  return (material.categoryCode == null || material.categoryCode === starterCategory ? legacyStarterSettings.get(name) : undefined)
    ?? { estimateMode: 'bulk' };
}

export function estimateMulchLayer(area: Pick<BedBounds, 'widthCm' | 'lengthCm'>, layer: MulchLayer): Estimate | undefined {
  const settings = mulchEstimateSettings(layer.material);
  if (!settings) return;
  const areaCm2 = area.widthCm * area.lengthCm;
  const weight = layer.weightPerUnit ?? defaultMulchWeightPerUnit(layer.material, settings.estimateMode);
  if (settings.estimateMode === 'sheet') {
    const quantity = areaCm2 / 10_000;
    return { unit: 'm²', quantity, weightKg: validMulchMeasurement(weight) ? quantity * weight : null };
  }
  const depth = layer.depthCm ?? settings.defaultDepthCm;
  const quantity = validMulchMeasurement(depth) ? areaCm2 * depth / 1000 : null;
  return { unit: 'L', quantity, weightKg: quantity !== null && validMulchMeasurement(weight) ? (quantity / 1000) * weight : null };
}

export function totalMulchEstimates(areas: readonly MulchArea[]) {
  const totals = new Map<string, Estimate & { key: string; material: MulchType; missingDepth: number; missingWeight: number }>();
  for (const area of areas) {
    for (const layer of area.layers) {
      const estimate = estimateMulchLayer(area, layer);
      if (!estimate) continue;
      const key = `${layer.material.id}:${estimate.unit}`;
      const total = totals.get(key) ?? {
        key, material: layer.material, unit: estimate.unit, quantity: null, weightKg: null, missingDepth: 0, missingWeight: 0,
      };
      if (layer.material.version > total.material.version) total.material = layer.material;
      if (estimate.quantity === null) total.missingDepth++;
      else {
        total.quantity = (total.quantity ?? 0) + estimate.quantity;
        if (estimate.weightKg === null) total.missingWeight++;
        else total.weightKg = (total.weightKg ?? 0) + estimate.weightKg;
      }
      totals.set(key, total);
    }
  }
  return [...totals.values()];
}

export function formatMulchQuantity(quantity: number, unit: Unit | 'kg', locale: string) {
  if (unit === 'm²') return formatSquareMetres(quantity, locale);
  return `${quantity.toLocaleString(locale, { maximumFractionDigits: 0 })} ${unit}`;
}

export function formatMulchEstimate({ quantity, unit, weightKg }: Estimate, locale: string) {
  if (quantity === null) return '';
  const amount = formatMulchQuantity(quantity, unit, locale);
  return weightKg === null ? amount : `${amount} · ${formatMulchQuantity(weightKg, 'kg', locale)}`;
}
