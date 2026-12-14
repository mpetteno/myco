import type { BedAreaPlan } from './areaPlan';
import type { GardenDimensions } from './garden';

export type BedPlans = { readonly areaPlan?: BedAreaPlan };

export type BedDetails = GardenDimensions & {
  readonly name: string;
};

export type BedBounds = GardenDimensions & {
  readonly xCm: number;
  readonly yCm: number;
};

export type Bed = BedDetails &
  BedBounds &
  BedPlans & {
    readonly id: string;
  };
export type BedCopy = BedDetails & BedPlans;

export type LayoutFootprint = BedBounds & { readonly id: string };

export function isInsideGarden(bed: BedBounds, garden: GardenDimensions): boolean {
  return (
    bed.xCm >= 0 && bed.yCm >= 0 && bed.xCm <= garden.widthCm - bed.widthCm && bed.yCm <= garden.lengthCm - bed.lengthCm
  );
}

export function bedsOverlap(a: BedBounds, b: BedBounds): boolean {
  return (
    a.xCm < b.xCm + b.widthCm && a.xCm + a.widthCm > b.xCm && a.yCm < b.yCm + b.lengthCm && a.yCm + a.lengthCm > b.yCm
  );
}

export function findFreePosition(
  details: GardenDimensions,
  garden: GardenDimensions,
  beds: readonly BedBounds[],
): { xCm: number; yCm: number } | null {
  // The first free position must start at the origin or at an existing bed's edge.
  // Checking those edges avoids scanning every 5 cm cell of a large garden.
  const xPositions = [...new Set([0, ...beds.map((bed) => bed.xCm + bed.widthCm)])].sort((a, b) => a - b);
  const yPositions = [...new Set([0, ...beds.map((bed) => bed.yCm + bed.lengthCm)])].sort((a, b) => a - b);

  for (const yCm of yPositions) {
    for (const xCm of xPositions) {
      const candidate = { ...details, xCm, yCm };
      if (isInsideGarden(candidate, garden) && !beds.some((bed) => bedsOverlap(candidate, bed))) {
        return { xCm, yCm };
      }
    }
  }
  return null;
}
