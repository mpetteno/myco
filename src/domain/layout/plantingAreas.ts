/*
 * The rectangle a new area takes in a bed: each side is tried at the whole bed, half of it,
 * 100 cm and 5 cm, largest first, and the first size with free space wins. So the first area
 * of an empty bed fills it.
 * See docs/planting.md, "Using the planner".
 */

import { findFreePosition } from './bed';
import type { BedBounds } from './bed';
import { GRID_SIZE_CM, halfOnGridCm } from './garden';
import type { GardenDimensions } from './garden';

// A new area that cannot have the whole bed or half of it is tried at this size.
const PREFERRED_AREA_SIZE_CM = 100;

export function freeArea(size: GardenDimensions, areas: readonly BedBounds[]): BedBounds | null {
  const widths = [
    ...new Set([
      size.widthCm,
      Math.max(GRID_SIZE_CM, halfOnGridCm(size.widthCm)),
      Math.min(PREFERRED_AREA_SIZE_CM, size.widthCm),
      GRID_SIZE_CM,
    ]),
  ].sort((a, b) => b - a);
  const lengths = [
    ...new Set([
      size.lengthCm,
      Math.max(GRID_SIZE_CM, halfOnGridCm(size.lengthCm)),
      Math.min(PREFERRED_AREA_SIZE_CM, size.lengthCm),
      GRID_SIZE_CM,
    ]),
  ].sort((a, b) => b - a);
  for (const widthCm of widths)
    for (const lengthCm of lengths) {
      const position = findFreePosition({ widthCm, lengthCm }, size, areas);
      if (position) return { ...position, widthCm, lengthCm };
    }
  return null;
}
