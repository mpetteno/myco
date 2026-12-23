/*
 * The distances drawn around a selected bed, one per side, in cm: to the garden border, or to
 * the nearest bed or composter facing that side when it is closer. A side that touches one has none.
 * A neighbour faces a side only where the two overlap along it, and the distance is drawn at the
 * middle of that stretch.
 * See docs/planting.md, "Lay out the garden".
 */

import type { LayoutFootprint } from './bed';
import type { SizeCm } from './garden';
import { facing } from './geometry';
import type { PointCm, RectCm } from './geometry';
import type { ClearanceSide } from './plantClearances';

// The sides a gap to a neighbour is looked for on, in the order the gaps are given.
const gapSides = ['left', 'right', 'top', 'bottom'] as const satisfies readonly ClearanceSide[];

export type BedClearance = {
  readonly side: ClearanceSide;
  readonly kind: 'border' | 'neighbour';
  readonly distanceCm: number;
  readonly start: PointCm;
  readonly end: PointCm;
};

/** The distances around `bed`; `footprints` are the beds, which may hold the bed itself, and the composters. */
export function bedClearances(
  bed: LayoutFootprint,
  garden: SizeCm,
  footprints: readonly LayoutFootprint[],
): BedClearance[] {
  const guides = borderClearances(bed, garden);
  for (const other of footprints) {
    if (other.id === bed.id) continue;
    for (const { side, start, end } of facingGaps(bed, other)) {
      const index = guides.findIndex((guide) => guide.side === side);
      const distanceCm = Math.abs(end.xCm - start.xCm) + Math.abs(end.yCm - start.yCm);
      if (distanceCm < guides[index].distanceCm)
        guides[index] = { ...guides[index], kind: 'neighbour', distanceCm, start, end };
    }
  }
  return guides.filter(({ distanceCm }) => distanceCm !== 0);
}

// The gap from one side of a bed to the garden border, drawn from the middle of that side.
function borderClearances(bed: RectCm, garden: SizeCm): BedClearance[] {
  const rightCm = bed.xCm + bed.widthCm;
  const bottomCm = bed.yCm + bed.lengthCm;
  const midX = bed.xCm + bed.widthCm / 2;
  const midY = bed.yCm + bed.lengthCm / 2;
  const border = { kind: 'border' } as const;
  return [
    {
      side: 'left',
      ...border,
      distanceCm: bed.xCm,
      start: { xCm: 0, yCm: midY },
      end: { xCm: bed.xCm, yCm: midY },
    },
    {
      side: 'right',
      ...border,
      distanceCm: garden.widthCm - rightCm,
      start: { xCm: rightCm, yCm: midY },
      end: { xCm: garden.widthCm, yCm: midY },
    },
    {
      side: 'top',
      ...border,
      distanceCm: bed.yCm,
      start: { xCm: midX, yCm: 0 },
      end: { xCm: midX, yCm: bed.yCm },
    },
    {
      side: 'bottom',
      ...border,
      distanceCm: garden.lengthCm - bottomCm,
      start: { xCm: midX, yCm: bottomCm },
      end: { xCm: midX, yCm: garden.lengthCm },
    },
  ];
}

// The gaps between a bed and a neighbour that faces it, in the order left, right, top, bottom.
// A side gap is measured only where the two face one another, at the middle of that stretch.
function facingGaps(bed: RectCm, other: RectCm): { side: ClearanceSide; start: PointCm; end: PointCm }[] {
  return gapSides.flatMap((side) => {
    const faced = facing(bed, other, side);
    if (!faced) return [];
    const middle = (faced.startCm + faced.endCm) / 2;
    const sideways = side === 'left' || side === 'right';
    const edge = { left: bed.xCm, right: bed.xCm + bed.widthCm, top: bed.yCm, bottom: bed.yCm + bed.lengthCm }[side];
    const [from, to] = side === 'left' || side === 'top' ? [edge - faced.gapCm, edge] : [edge, edge + faced.gapCm];
    const point = (value: number): PointCm => (sideways ? { xCm: value, yCm: middle } : { xCm: middle, yCm: value });
    return [{ side, start: point(from), end: point(to) }];
  });
}
