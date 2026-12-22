/*
 * Where a moved bed lands: the proposed position brought to the 5 cm grid and kept inside the
 * garden. A position over another bed or a composter is refused with null, not adjusted.
 * See docs/planting.md, "Lay out the garden".
 */

import type { LayoutFootprint } from './bed';
import type { GardenDimensions } from './garden';
import { snapToGridCm } from './garden';
import { contains, overlaps } from './geometry';

export type BedPosition = {
  readonly xCm: number;
  readonly yCm: number;
};

export function getBedMovePosition(
  bed: LayoutFootprint,
  proposed: BedPosition,
  garden: GardenDimensions,
  beds: readonly LayoutFootprint[],
): BedPosition | null {
  if (!Number.isFinite(proposed.xCm) || !Number.isFinite(proposed.yCm)) return null;

  const position = {
    xCm: Math.max(0, Math.min(garden.widthCm - bed.widthCm, snapToGridCm(proposed.xCm))),
    yCm: Math.max(0, Math.min(garden.lengthCm - bed.lengthCm, snapToGridCm(proposed.yCm))),
  };
  const moved = { ...bed, ...position };
  if (!contains(garden, moved) || beds.some((other) => other.id !== bed.id && overlaps(moved, other))) {
    return null;
  }
  return position;
}
