/*
 * A bed: a named rectangle of the garden, in cm from the garden's top-left corner, with an
 * optional area plan, and the first free place for a new one. Overlap and fit are those of
 * `geometry.ts`, for beds, areas and composters alike. See docs/saved-gardens.md, "Garden
 * identity and draft layouts".
 */

import type { AreaPlan } from './areaPlan';
import type { SizeCm } from './garden';
import { contains, overlaps } from './geometry';
import type { PointCm, RectCm } from './geometry';

/** A plan the bed editor saves. A save always carries one, so it never takes a bed's plan away. */
export type BedPlanSave = { readonly areaPlan: AreaPlan };

export type BedDetails = SizeCm & {
  readonly name: string;
};

export type Bed = BedDetails &
  RectCm & {
    readonly id: string;
    readonly areaPlan?: AreaPlan;
  };

export type BedCopy = BedDetails & Pick<Bed, 'areaPlan'>;

/** The rectangle of a bed, an area or a composter, with its id. */
export type LayoutFootprint = RectCm & { readonly id: string };

/** The first free place for a rectangle, row by row from the top left; null when there is none. */
export function findFreePosition(size: SizeCm, container: SizeCm, obstacles: readonly RectCm[]): PointCm | null {
  // The first free position must start at the origin or at an existing bed's edge.
  // Checking those edges avoids scanning every 5 cm cell of a large garden.
  const xPositions = [...new Set([0, ...obstacles.map((bed) => bed.xCm + bed.widthCm)])].sort((a, b) => a - b);
  const yPositions = [...new Set([0, ...obstacles.map((bed) => bed.yCm + bed.lengthCm)])].sort((a, b) => a - b);

  for (const yCm of yPositions) {
    for (const xCm of xPositions) {
      const candidate = { ...size, xCm, yCm };
      if (contains(container, candidate) && !obstacles.some((bed) => overlaps(candidate, bed))) {
        return { xCm, yCm };
      }
    }
  }
  return null;
}
