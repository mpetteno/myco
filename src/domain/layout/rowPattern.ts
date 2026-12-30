/*
 * The pattern of a row area: one crop, crops alternating row by row, or crops alternating
 * along every row. A mixed pattern holds two to eight components with at least two different
 * crops, and a planted position is named 'row:component:column'. The database checks the same.
 * See docs/mixed-crop-planting.md, "Pattern choices".
 */

import { MAX_ID_LENGTH } from '@/domain/fieldLimits';
import type { Message, TranslationKey } from '@/shared/i18n/i18n';
import { everyValue } from '@/shared/types/everyValue';
import { isOneOf } from '@/shared/types/isOneOf';

import type { CropSnapshot } from './cropSnapshot';
import { cropSelectionKey, validCropSnapshot } from './cropSnapshot';
import { GRID_SIZE_CM, ceilToGridCm } from './garden';

export type RowComponent = { readonly id: string; readonly crop: CropSnapshot; readonly plantSpacingCm: number };

export const IN_ROW_SEQUENCES = ['repeat', 'shifted', 'mirrored'] as const;

export type InRowSequence = (typeof IN_ROW_SEQUENCES)[number];

/** The message that names each way of repeating a group of crops along a row. */
export const inRowSequenceLabels = {
  repeat: 'editor.repeat',
  shifted: 'editor.shifted',
  mirrored: 'editor.mirrored',
} as const satisfies Record<InRowSequence, TranslationKey>;

export type RowPattern =
  | { readonly kind: 'single'; readonly crop: CropSnapshot; readonly plantSpacingCm: number }
  | { readonly kind: 'alternating'; readonly components: readonly RowComponent[] }
  | { readonly kind: 'in-row'; readonly sequence: InRowSequence; readonly components: readonly RowComponent[] };

/** The kinds of pattern, in the order a person chooses among them: every kind, and only those. */
export const rowPatternKinds = everyValue<RowPattern['kind']>()(['single', 'alternating', 'in-row']);

/** A pattern that mixes crops, in turn along the row or row by row. */
export type MixedPattern = Exclude<RowPattern, { readonly kind: 'single' }>;

export const MAX_ROW_COMPONENTS = 8;

export const patternComponents = (pattern: RowPattern): readonly RowComponent[] =>
  pattern.kind === 'single'
    ? [{ id: 'single', crop: pattern.crop, plantSpacingCm: pattern.plantSpacingCm }]
    : pattern.components;

/**
 * The widest row spacing the pattern's crops name, once every component has a crop that names one;
 * 0 while one does not, so that the row target waits for a value. See docs/mixed-crop-planting.md,
 * "Between rows".
 */
export function widestRowSpacingCm(pattern: RowPattern): number {
  let widest = 0;
  for (const { crop } of patternComponents(pattern)) {
    if (!crop.id || crop.rowSpacingCm === null) return 0;
    widest = Math.max(widest, crop.rowSpacingCm);
  }
  return widest;
}

/**
 * Whether the distance between two rows is one between rows of the same crop, whatever its
 * cultivar: always, unless whole rows alternate. See docs/mixed-crop-planting.md, "Between rows".
 */
export function sameCropRows(pattern: RowPattern, first: number, second: number): boolean {
  if (pattern.kind !== 'alternating') return true;
  const { components } = pattern;
  return components[first % components.length].crop.id === components[second % components.length].crop.id;
}

/** The gap between the plants along an in-row pattern's rows: its widest component's, on the grid; null while a component has none. */
export function inRowGapCm(pattern: Extract<RowPattern, { kind: 'in-row' }>): number | null {
  const spacings = pattern.components.map((component) => component.plantSpacingCm);
  return spacings.every((spacing) => spacing > 0) ? ceilToGridCm(Math.max(...spacings)) : null;
}

/** Names a planted position by row, component and column, each counted from 0. Records keep them. */
export const plantPositionId = (row: number, component: number, column: number): string =>
  `${row}:${component}:${column}`;

export const validPlantPositionId = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{1,6}:[0-7]:\d{1,6}$/.test(value);

/** The component a position's id names, counted from 0: the second number `plantPositionId` was given. */
export const positionComponent = (positionId: string): number => Number(positionId.split(':')[1]);

export function plantedPatternComponents(pattern: RowPattern, positions?: readonly string[]): RowComponent[] {
  const occupied = positions && new Set(positions.map(positionComponent));
  return patternComponents(pattern).filter((_, index) => !occupied || occupied.has(index));
}

export function inRowComponentIndex(sequence: InRowSequence, row: number, column: number, components: number): number {
  if (sequence === 'shifted') return (column + row) % components;
  if (sequence === 'mirrored' && row % 2) return components - 1 - (column % components);
  return column % components;
}

export function validateRowPattern(value: unknown): Message | null {
  if (!object(value) || typeof value.kind !== 'string' || !['single', 'alternating', 'in-row'].includes(value.kind))
    return { key: 'planting.validation.choosePattern' };
  if (value.kind === 'single') {
    if (
      Object.keys(value).some((key) => !['kind', 'crop', 'plantSpacingCm'].includes(key)) ||
      !validCropSnapshot(value.crop)
    )
      return { key: 'planting.validation.invalidSingle' };
    // The spacing is an editable field: an empty value is an ordinary correction, not a broken pattern.
    return distance(value.plantSpacingCm) ? null : { key: 'planting.validation.plantingFields' };
  }
  if (value.kind === 'in-row' && !isOneOf(IN_ROW_SEQUENCES, value.sequence))
    return { key: 'planting.validation.chooseArrangement' };
  if (
    Object.keys(value).some(
      (key) => !['kind', 'components', ...(value.kind === 'in-row' ? ['sequence'] : [])].includes(key),
    ) ||
    !Array.isArray(value.components) ||
    value.components.length < 2 ||
    value.components.length > MAX_ROW_COMPONENTS
  )
    return { key: 'planting.validation.componentCount' };
  const ids = new Set<string>(),
    crops = new Set<string>();
  for (const component of value.components) {
    if (
      !object(component) ||
      Object.keys(component).some((key) => !['id', 'crop', 'plantSpacingCm'].includes(key)) ||
      typeof component.id !== 'string' ||
      !component.id.trim() ||
      component.id.length > MAX_ID_LENGTH ||
      ids.has(component.id) ||
      !validCropSnapshot(component.crop) ||
      !distance(component.plantSpacingCm)
    )
      return { key: 'planting.validation.invalidRowComponent' };
    ids.add(component.id);
    crops.add(cropSelectionKey(component.crop));
  }
  return crops.size < 2 ? { key: 'planting.validation.differentCrops' } : null;
}

const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const distance = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= Number.MAX_SAFE_INTEGER - GRID_SIZE_CM;
