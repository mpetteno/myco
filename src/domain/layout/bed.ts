/*
 * A bed: a named rectangle of the garden, in cm from the garden's top-left corner, with an
 * optional area plan, and the first free place for a new one. Overlap and fit are those of
 * `geometry.ts`, for beds, areas and composters alike. See docs/saved-gardens.md, "Garden
 * identity and draft layouts".
 */

import type { BedAreaPlan } from './areaPlan';
import type { GardenDimensions } from './garden';
import { contains, overlaps } from './geometry';
import type { PointCm, RectCm } from './geometry';

export type BedPlans = { readonly areaPlan?: BedAreaPlan };

/** A plan the bed editor saves. A save always carries one, so it never takes a bed's plan away. */
export type BedPlanSave = { readonly areaPlan: BedAreaPlan };

export type BedDetails = GardenDimensions & {
  readonly name: string;
};

/** A bed's rectangle; Stage 7 names it `RectCm` everywhere. */
export type BedBounds = RectCm;

export type Bed = BedDetails &
  BedBounds &
  BedPlans & {
    readonly id: string;
  };

export type BedCopy = BedDetails & BedPlans;

/** The rectangle of a bed, an area or a composter, with its id. */
export type LayoutFootprint = RectCm & { readonly id: string };

/** The first free place for a rectangle, row by row from the top left; null when there is none. */
export function findFreePosition(
  details: GardenDimensions,
  garden: GardenDimensions,
  beds: readonly BedBounds[],
): PointCm | null {
  // The first free position must start at the origin or at an existing bed's edge.
  // Checking those edges avoids scanning every 5 cm cell of a large garden.
  const xPositions = [...new Set([0, ...beds.map((bed) => bed.xCm + bed.widthCm)])].sort((a, b) => a - b);
  const yPositions = [...new Set([0, ...beds.map((bed) => bed.yCm + bed.lengthCm)])].sort((a, b) => a - b);

  for (const yCm of yPositions) {
    for (const xCm of xPositions) {
      const candidate = { ...details, xCm, yCm };
      if (contains(garden, candidate) && !beds.some((bed) => overlaps(candidate, bed))) {
        return { xCm, yCm };
      }
    }
  }
  return null;
}
