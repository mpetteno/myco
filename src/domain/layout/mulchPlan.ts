/*
 * The mulch of an area: its layers, bottom to top, each with a snapshot of its material, saved
 * in the area's `mulch`. An area's layers are checked here; the drawing, the estimate and the
 * work read them from the areas that have any (`mulchedAreas`). See docs/mulch.md, "Layers
 * attached to an area".
 */

import type { MulchCatalogue, MulchType } from '@/domain/catalogue/mulchCatalogue';
import { validMulchMeasurement, validMulchEstimateSettings } from '@/domain/catalogue/mulchCatalogue';
import { MAX_ID_LENGTH, MAX_NAME_LENGTH, MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import type { Message, TranslationKey } from '@/shared/i18n/i18n';

import { mulchEstimateSettings } from './mulchEstimate';

/** Mulch is left open in a circle of this radius around every plant. */
export const MULCH_OPENING_RADIUS_CM = 5;

export const MAX_MULCH_LAYERS = 8;

/** The choices for the mulch an area has when layers are laid on it. */
export const presentMulch = ['keep', 'replace'] as const;

/** weightPerUnit is kg/m³ for bulk mulch and kg/m² for sheet mulch. */
export type MulchLayer = {
  readonly id: string;
  readonly material: MulchType;
  readonly depthCm?: number;
  readonly weightPerUnit?: number;
};

/** A type of mulch and the areas that have it, by their number in the bed, counted from 1. */
export type MulchedWith = { readonly material: MulchType; readonly numbers: readonly number[] };

/** A type of mulch and the beds that have it: with every one of their areas, or with those numbered. */
export type MulchedBeds = {
  readonly material: MulchType;
  readonly wholeBeds: readonly { readonly id: string; readonly name: string }[];
  readonly partlyIn: readonly { readonly id: string; readonly name: string; readonly numbers: readonly number[] }[];
};

/** Layers to lay on several areas at once, bottom to top, and what happens to the mulch the areas have. */
export type LaidMulch = {
  readonly layers: readonly Omit<MulchLayer, 'id'>[];
  readonly present: PresentMulch;
};

/** Whether the mulch an area has stays under the new layers, or goes. */
export type PresentMulch = (typeof presentMulch)[number];

const mulchAmountFields = ['depthCm', 'weightPerUnit'] as const;

/** The amounts a layer of mulch may have of its own: how deep it is, and how much a unit of it weighs. */
export type MulchAmountField = (typeof mulchAmountFields)[number];

type BedMulch = {
  readonly id: string;
  readonly name: string;
  readonly areas: readonly { readonly mulch: readonly MulchLayer[] }[];
};

/** The materials a catalogue offers, by id; none without a catalogue. */
export function availableMaterials(catalogue: MulchCatalogue | null): ReadonlyMap<string, MulchType> {
  return new Map(catalogue?.types.map((material) => [material.id, material]));
}

/** The types of mulch of a bed's areas, each once with its areas, however many layers of it one has. */
export function areasByMulch(areas: readonly { readonly mulch: readonly MulchLayer[] }[]): MulchedWith[] {
  const types = new Map<string, MulchedWith>();
  for (const [index, { mulch }] of areas.entries())
    for (const { material } of mulch) {
      const known = types.get(material.id) ?? { material, numbers: [] };
      types.set(material.id, {
        material: material.version > known.material.version ? material : known.material,
        numbers: known.numbers.includes(index + 1) ? known.numbers : [...known.numbers, index + 1],
      });
    }
  return [...types.values()];
}

/** The types of mulch of a garden's beds, each once with the beds that have it. */
export function bedsByMulch(beds: readonly BedMulch[]): MulchedBeds[] {
  const types = new Map<string, MulchedBeds>();
  for (const { id, name, areas } of beds)
    for (const { material, numbers } of areasByMulch(areas)) {
      const known = types.get(material.id) ?? { material, wholeBeds: [], partlyIn: [] };
      const whole = numbers.length === areas.length;
      types.set(material.id, {
        material: material.version > known.material.version ? material : known.material,
        wholeBeds: whole ? [...known.wholeBeds, { id, name }] : known.wholeBeds,
        partlyIn: whole ? known.partlyIn : [...known.partlyIn, { id, name, numbers }],
      });
    }
  return [...types.values()];
}

/** Whether several areas all have the same mulch: the same materials in the same order, laid with the same amounts. */
export function sharedMulch(areas: readonly { readonly mulch: readonly MulchLayer[] }[]): boolean {
  const laid = new Set(areas.map(({ mulch }) => mulchKey(mulch)));
  return areas.length > 1 && laid.size === 1 && areas[0].mulch.length > 0;
}

/** What an area is mulched with, to compare it with another: the materials in their order and the amounts. Empty without mulch. */
export const mulchKey = (mulch: readonly MulchLayer[]): string =>
  mulch.length
    ? JSON.stringify(mulch.map(({ material, depthCm, weightPerUnit }) => [material.id, depthCm, weightPerUnit]))
    : '';

/** The layer with another amount, or without that amount of its own. */
export function withMeasurement(layer: MulchLayer, field: MulchAmountField, value: number | undefined): MulchLayer {
  if (layer[field] === value) return layer;
  const { [field]: _amount, ...rest } = layer;
  return value === undefined ? rest : { ...rest, [field]: value };
}

/**
 * An area's layers with others laid on top, or in their place. Laid on a layer of its own material, a
 * layer is not doubled: where the top of the area has the materials the new stack starts with, in the
 * same order, those layers take the new amounts. The same layers when nothing changes, and null
 * when they would be too many.
 */
export function withLaidMulch(
  layers: readonly MulchLayer[],
  { layers: laid, present }: LaidMulch,
): readonly MulchLayer[] | null {
  const start = present === 'replace' ? 0 : layers.length - layersInCommon(layers, laid);
  const next = [
    ...layers.slice(0, start),
    ...laid.map((layer, index) => {
      const there = layers.at(start + index);
      if (there?.material.id !== layer.material.id) return { ...layer, id: crypto.randomUUID() };
      return sameLayer(there, layer) ? there : { ...layer, id: there.id };
    }),
  ];
  if (next.length === layers.length && next.every((layer, index) => layer === layers[index])) return layers;
  return next.length > MAX_MULCH_LAYERS ? null : next;
}

/**
 * The layer with the catalogue's current settings for its material, keeping the measurements
 * that still fit how the material is estimated; null when the catalogue's settings are already
 * the layer's, or there are none to take.
 */
export function catalogueLayerUpdate(layer: MulchLayer, current: MulchType | undefined): MulchLayer | null {
  const own = mulchEstimateSettings(layer.material);
  const settings = current && mulchEstimateSettings(current);
  if (!own || !settings) return null;
  if (own.estimateMode === settings.estimateMode && own.defaultDepthCm === settings.defaultDepthCm) return null;
  const {
    depthCm,
    weightPerUnit,
    material: { defaultDepthCm: _default, ...material },
    ...rest
  } = layer;
  return {
    ...rest,
    material: { ...material, ...settings },
    ...(settings.estimateMode === 'bulk' && depthCm !== undefined && { depthCm }),
    ...(settings.estimateMode === own.estimateMode && weightPerUnit !== undefined && { weightPerUnit }),
  };
}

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

// How many layers at the top of an area are of the materials that the laid ones start with, in order.
function layersInCommon(layers: readonly MulchLayer[], laid: LaidMulch['layers']): number {
  const most = Math.min(layers.length, laid.length);
  const matches = (count: number) =>
    layers.slice(layers.length - count).every(({ material }, index) => material.id === laid[index].material.id);
  return Array.from({ length: most }, (_, index) => most - index).find(matches) ?? 0;
}

const sameLayer = (a: MulchLayer, b: Omit<MulchLayer, 'id'>): boolean =>
  a.material.version === b.material.version && a.depthCm === b.depthCm && a.weightPerUnit === b.weightPerUnit;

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
