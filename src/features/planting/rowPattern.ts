import { english } from '../../shared/i18n/i18n';
import type { Translator } from '../../shared/i18n/i18n';
import type { PlantSnapshot } from './plantingPlan';
import { plantSelectionKey, validatePlantingPlan } from './plantingPlan';

export type RowComponent = { id: string; plant: PlantSnapshot; plantSpacingCm: number };
export type RowSection = RowComponent & { lengthWeight: number };
export const IN_ROW_SEQUENCES = ['repeat', 'shifted', 'mirrored'] as const;
export type InRowSequence = typeof IN_ROW_SEQUENCES[number];
export type RowPattern =
  | { kind: 'single'; plant: PlantSnapshot; plantSpacingCm: number }
  | { kind: 'alternating'; entries: RowComponent[] }
  | { kind: 'in-row'; sequence: InRowSequence; entries: RowComponent[] }
  | { kind: 'sections'; entries: RowSection[] };

export const MAX_ROW_COMPONENTS = 8;
export const gridDistance = (cm: number) => Math.ceil(cm / 5) * 5;
export const patternComponents = (pattern: RowPattern): RowComponent[] => pattern.kind === 'single'
  ? [{ id: 'single', plant: pattern.plant, plantSpacingCm: pattern.plantSpacingCm }] : pattern.entries;
export const plantPositionId = (row: number, component: number, column: number) => `${row}:${component}:${column}`;
export const validPlantPositionId = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{1,5}:[0-7]:\d{1,5}$/.test(value);

export function plantedPatternComponents(pattern: RowPattern, pending?: string[], positions?: string[]) {
  const occupied = positions && new Set(positions.map(position => Number(position.split(':')[1])));
  return patternComponents(pattern).filter(({ plant }, index) =>
    (!occupied || occupied.has(index)) && !pending?.includes(plantSelectionKey(plant)));
}

export function inRowComponentIndex(sequence: InRowSequence, row: number, column: number, entries: number): number {
  if (sequence === 'shifted') return (column + row) % entries;
  if (sequence === 'mirrored' && row % 2) return entries - 1 - column % entries;
  return column % entries;
}

export function validPlantSnapshot(plant: unknown): plant is PlantSnapshot {
  // Reuse snapshot validation, independently of whether this crop fits a rectangle.
  return validatePlantingPlan({ version: 5, respectAreaSpacing: false, advice: [], areas: [{
    id: 'reference', xCm: 0, yCm: 0, widthCm: 5, lengthCm: 5, plant,
    plantSpacingCm: 5, rowSpacingCm: 5, rowDirection: 'length', rowCount: 1,
  }] }, { widthCm: 5, lengthCm: 5 }) === null;
}

const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const distance = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= Number.MAX_SAFE_INTEGER - 5;
export function validateRowPattern(value: unknown, t: Translator = english): string | null {
  if (!object(value) || typeof value.kind !== 'string' || !['single', 'alternating', 'in-row', 'sections'].includes(value.kind)) return t('planting.validation.choosePattern');
  if (value.kind === 'single') {
    if (Object.keys(value).some(key => !['kind', 'plant', 'plantSpacingCm'].includes(key)) || !validPlantSnapshot(value.plant)) return t('planting.validation.invalidSingle');
    // The spacing is an editable field: an empty value is an ordinary correction, not a broken pattern.
    return distance(value.plantSpacingCm) ? null : t('planting.validation.plantingFields');
  }
  if (value.kind === 'in-row' && !IN_ROW_SEQUENCES.includes(value.sequence as InRowSequence)) return t('planting.validation.chooseArrangement');
  if (Object.keys(value).some(key => !['kind', 'entries', ...(value.kind === 'in-row' ? ['sequence'] : [])].includes(key)) || !Array.isArray(value.entries)
    || value.entries.length < 2 || value.entries.length > MAX_ROW_COMPONENTS) return t('planting.validation.componentCount');
  const ids = new Set<string>(), crops = new Set<string>();
  for (const entry of value.entries) {
    if (!object(entry) || Object.keys(entry).some(key => !['id', 'plant', 'plantSpacingCm', ...(value.kind === 'sections' ? ['lengthWeight'] : [])].includes(key))
      || typeof entry.id !== 'string' || !entry.id.trim() || entry.id.length > 128 || ids.has(entry.id)
      || !validPlantSnapshot(entry.plant) || !distance(entry.plantSpacingCm)) return t('planting.validation.invalidRowComponent');
    if (value.kind === 'sections' && (typeof entry.lengthWeight !== 'number' || !Number.isSafeInteger(entry.lengthWeight) || entry.lengthWeight < 1)) return t('planting.validation.sectionWeights');
    ids.add(entry.id);
    crops.add(JSON.stringify([entry.plant.id, entry.plant.cultivarId ?? null]));
  }
  return crops.size < 2 ? t('planting.validation.differentCrops') : null;
}

/** Largest remainders with exact integer arithmetic; equal remainders favour earlier entries. */
export function allocateSectionLengths(lengthCm: number, weights: readonly number[]): number[] {
  if (!Number.isSafeInteger(lengthCm) || lengthCm < 5 || lengthCm % 5 || weights.length < 2 || weights.length > MAX_ROW_COMPONENTS
    || weights.some(weight => !Number.isSafeInteger(weight) || weight < 1)) throw new Error('Invalid section allocation.');
  const cells = BigInt(lengthCm / 5), total = weights.reduce((sum, weight) => sum + BigInt(weight), 0n);
  const shares = weights.map((weight, index) => ({ index, cells: cells * BigInt(weight) / total, remainder: cells * BigInt(weight) % total }));
  const remaining = Number(cells - shares.reduce((sum, share) => sum + share.cells, 0n));
  const ranked = [...shares].sort((a, b) => a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1);
  for (let i = 0; i < remaining; i++) ranked[i].cells++;
  return shares.map(share => Number(share.cells) * 5);
}
