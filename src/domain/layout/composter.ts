/*
 * A composter: a cube or a cylinder that takes a square of the map, in cm on the 5 cm grid,
 * and how far its compost goes over the beds. It may stand outside the garden but never over
 * a bed or another composter; the database refuses the same.
 * See docs/saved-gardens.md, "Composters".
 */

import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { english } from '@/shared/i18n/i18n';
import type { TranslationKey, Translator } from '@/shared/i18n/i18n';
import { everyValue } from '@/shared/types/everyValue';
import { CM3_PER_LITRE } from '@/shared/units/volume';

import { findFreePosition } from './bed';
import type { Bed, LayoutFootprint } from './bed';
import type { BedPosition } from './bedMovement';
import { GRID_SIZE_CM, snapToGridCm } from './garden';
import type { GardenDimensions } from './garden';
import { overlaps } from './geometry';

export type ComposterShape =
  | { readonly shape: 'cube'; readonly sideCm: number }
  | { readonly shape: 'cylinder'; readonly radiusCm: number; readonly heightCm: number };

/** The shapes, in the order a person chooses among them: every shape, and only those. */
export const composterShapes = everyValue<ComposterShape['shape']>()(['cube', 'cylinder']);

/** The message that names each shape. */
export const composterShapeLabels = {
  cube: 'composter.cube',
  cylinder: 'composter.cylinder',
} as const satisfies Record<ComposterShape['shape'], TranslationKey>;

export type ComposterDetails = ComposterShape & { readonly name: string };

export type Composter = ComposterDetails & BedPosition & { readonly id: string };

// oxlint-disable-next-line no-magic-numbers -- the list is the definition: how full a composter can be recorded, in percent
export const fillLevels = [0, 20, 40, 60, 80, 100] as const;

export type FillLevel = (typeof fillLevels)[number];

/** The share of a composter's volume that comes out as usable compost. */
export const COVERAGE_CAPACITY_FRACTION = 0.8;

export const compostWeightReference = { depthCm: 3, kilogramsPerSquareMetre: 4 } as const;

export const DEFAULT_COMPOST_DEPTH_CM = compostWeightReference.depthCm;

/** How far the compost of one composter goes over the beds, smallest bed first. */
export type BedCoverage = {
  /** The beds reached, each with the litres it needs and the fraction of it that gets covered. */
  readonly rows: readonly { readonly bed: Bed; readonly litres: number; readonly fraction: number }[];
  readonly totalRequiredLitres: number;
  readonly remainingLitres: number;
  /** What would cover the smallest bed when the compost falls short: a thinner layer, or more compost. */
  readonly firstBedOptions: {
    readonly bedName: string;
    readonly maxDepthCm: number;
    readonly additionalLitres: number;
  } | null;
};

export function composterBounds(composter: Composter): LayoutFootprint {
  const size = footprintSize(composter);
  return { id: composter.id, xCm: composter.xCm, yCm: composter.yCm, widthCm: size, lengthCm: size };
}

export function getComposterMovePosition(
  bounds: LayoutFootprint,
  proposed: BedPosition,
  occupied: readonly LayoutFootprint[],
): BedPosition | null {
  const position = { xCm: snapToGridCm(proposed.xCm), yCm: snapToGridCm(proposed.yCm) };
  if (!validPosition(position, bounds.widthCm)) return null;
  const moved = { ...bounds, ...position };
  return occupied.some((item) => item.id !== bounds.id && overlaps(moved, item)) ? null : position;
}

/** A free place inside the garden or, failing that, beside its top edge: right first, then left. */
export function findComposterPosition(
  size: number,
  garden: GardenDimensions,
  occupied: readonly LayoutFootprint[],
): BedPosition | null {
  const inside = findFreePosition({ widthCm: size, lengthCm: size }, garden, occupied);
  if (inside) return inside;

  const topStrip = occupied.filter((item) => item.yCm < size && item.yCm + item.lengthCm > 0);
  const right = {
    xCm: topStrip.reduce((edge, item) => Math.max(edge, item.xCm + item.widthCm), garden.widthCm),
    yCm: 0,
  };
  if (validPosition(right, size)) return right;

  const left = { xCm: topStrip.reduce((edge, item) => Math.min(edge, item.xCm), 0) - size, yCm: 0 };
  return validPosition(left, size) ? left : null;
}

export function validComposterShape(shape: ComposterShape): boolean {
  if (shape.shape !== 'cube' && shape.shape !== 'cylinder') return false;
  const size = footprintSize(shape);
  return (
    Number.isSafeInteger(size) &&
    size >= GRID_SIZE_CM &&
    size % GRID_SIZE_CM === 0 &&
    (shape.shape === 'cube'
      ? typeof shape.sideCm === 'number'
      : typeof shape.radiusCm === 'number' && Number.isSafeInteger(shape.heightCm) && shape.heightCm >= 1)
  );
}

export function saveComposterInLayout(
  { dimensions, beds, composters = [] }: GardenDocument,
  details: ComposterDetails,
  { id, editing }: { readonly id: string; readonly editing: boolean },
  t: Translator,
): { composters: readonly Composter[]; error?: never } | { error: string; composters?: never } {
  const name = details.name.trim();
  if (!name || name.length > MAX_NAME_LENGTH || !validComposterShape(details)) return { error: t('composter.invalid') };
  const occupied = [...beds, ...composters.map(composterBounds)];
  const existing = composters.find((bin) => bin.id === id);
  if (editing && !existing) return { error: t('composter.unavailable') };
  const position = existing ?? findComposterPosition(footprintSize(details), dimensions, occupied);
  if (!position) return { error: t('composter.noSpace') };
  const bin = { ...details, name, id, xCm: position.xCm, yCm: position.yCm };
  if (!getComposterMovePosition(composterBounds(bin), position, occupied)) return { error: t('composter.overlap') };
  return { composters: existing ? composters.map((item) => (item.id === id ? bin : item)) : [...composters, bin] };
}

export function capacityLitres(shape: ComposterShape): number {
  return capacityCm3(shape) / CM3_PER_LITRE;
}

export function estimateBedCoverage(shape: ComposterShape, beds: readonly Bed[], depthCm: number): BedCoverage | null {
  if (!Number.isFinite(depthCm) || depthCm <= 0) return null;
  const sortedBeds = beds
    .map((bed) => ({ bed, areaCm2: bed.widthCm * bed.lengthCm }))
    .sort((a, b) => a.areaCm2 - b.areaCm2);
  const totalAreaCm2 = sortedBeds.reduce((area, bed) => area + bed.areaCm2, 0);
  const availableCm3 = capacityCm3(shape) * COVERAGE_CAPACITY_FRACTION;
  const toleranceCm3 = Number.EPSILON * availableCm3;
  const rows: { bed: Bed; litres: number; fraction: number }[] = [];
  let coveredAreaCm2 = 0;
  let remainingCm3 = availableCm3;
  for (const { bed, areaCm2 } of sortedBeds) {
    const neededCm3 = areaCm2 * depthCm;
    const totalAreaCm2 = coveredAreaCm2 + areaCm2;
    const remainingAfterBedCm3 = availableCm3 - totalAreaCm2 * depthCm;
    // Decimal depths can leave a rounding error when the bed fits exactly.
    if (remainingAfterBedCm3 < -toleranceCm3) {
      if (remainingCm3 > 0) rows.push({ bed, litres: neededCm3 / CM3_PER_LITRE, fraction: remainingCm3 / neededCm3 });
      break;
    }
    rows.push({ bed, litres: neededCm3 / CM3_PER_LITRE, fraction: 1 });
    coveredAreaCm2 = totalAreaCm2;
    remainingCm3 = remainingAfterBedCm3 > toleranceCm3 ? remainingAfterBedCm3 : 0;
  }
  const first = rows[0];
  const firstBedOptions =
    first && first.fraction < 1
      ? {
          bedName: first.bed.name,
          maxDepthCm: availableCm3 / sortedBeds[0].areaCm2,
          additionalLitres: first.litres - availableCm3 / CM3_PER_LITRE,
        }
      : null;
  return {
    rows,
    totalRequiredLitres: (totalAreaCm2 * depthCm) / CM3_PER_LITRE,
    remainingLitres: remainingCm3 / CM3_PER_LITRE,
    firstBedOptions,
  };
}

export function validateComposters(
  composters: readonly Composter[] | undefined,
  beds: readonly LayoutFootprint[],
  t: Translator = english,
): string | null {
  if (composters === undefined) return null;
  if (!Array.isArray(composters)) return t('composter.invalidCollection');
  const occupied: LayoutFootprint[] = [...beds];
  const ids = new Set(occupied.map(({ id }) => id));
  for (const bin of composters) {
    if (
      !bin ||
      typeof bin.id !== 'string' ||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(bin.id) ||
      ids.has(bin.id) ||
      typeof bin.name !== 'string' ||
      !bin.name.trim() ||
      bin.name.trim().length > MAX_NAME_LENGTH ||
      !validComposterShape(bin) ||
      !validPosition(bin, footprintSize(bin))
    )
      return t('composter.invalidDetails');
    const bounds = composterBounds(bin);
    if (occupied.some((other) => overlaps(bounds, other))) return t('composter.overlapsObject');
    ids.add(bin.id);
    occupied.push(bounds);
  }
  return null;
}

function validPosition({ xCm, yCm }: BedPosition, size: number) {
  return [xCm, yCm].every(
    (value) => Number.isSafeInteger(value) && value % GRID_SIZE_CM === 0 && Number.isSafeInteger(value + size),
  );
}

function capacityCm3(shape: ComposterShape) {
  // oxlint-disable-next-line no-magic-numbers -- the volume of a cube is its side cubed
  return shape.shape === 'cube' ? shape.sideCm ** 3 : Math.PI * shape.radiusCm ** 2 * shape.heightCm;
}

function footprintSize(shape: ComposterShape): number {
  return shape.shape === 'cube' ? shape.sideCm : shape.radiusCm * 2;
}
