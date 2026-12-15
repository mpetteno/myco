/*
 * The lines along which a bed is aligned with the garden border or with another bed: an edge
 * on an edge, or a centre on a centre. Only exact alignments count. A vertical line is given
 * by its x and a horizontal one by its y, in cm from the garden's top-left corner.
 * See docs/planting.md, "Lay out the garden".
 */

import type { Bed } from './bed';
import type { GardenDimensions } from './garden';

export type BedAlignment = {
  readonly axis: 'vertical' | 'horizontal';
  readonly positionCm: number;
};

type Rectangle = { readonly xCm: number; readonly yCm: number; readonly widthCm: number; readonly lengthCm: number };

export function getBedAlignments(bed: Bed, garden: GardenDimensions, beds: readonly Bed[]): BedAlignment[] {
  const references = [
    { id: 'garden-border', xCm: 0, yCm: 0, ...garden },
    ...beds.filter((other) => other.id !== bed.id),
  ];
  return (['vertical', 'horizontal'] as const).flatMap((axis) =>
    [...alignedPositions(bed, references, axis)].map((positionCm) => ({ axis, positionCm })),
  );
}

// The positions on one axis where the bed's edges or centre meet a reference's, in the order found.
function alignedPositions(bed: Rectangle, references: readonly Rectangle[], axis: BedAlignment['axis']): Set<number> {
  const [start, size] = span(bed, axis);
  const positions = new Set<number>();
  for (const reference of references) {
    const [otherStart, otherSize] = span(reference, axis);
    for (const edge of [start, start + size])
      if (edge === otherStart || edge === otherStart + otherSize) positions.add(edge);
    if (start + size / 2 === otherStart + otherSize / 2) positions.add(start + size / 2);
  }
  return positions;
}

// Where a rectangle starts on an axis, and how long it is along it.
function span(rectangle: Rectangle, axis: BedAlignment['axis']): [number, number] {
  return axis === 'vertical' ? [rectangle.xCm, rectangle.widthCm] : [rectangle.yCm, rectangle.lengthCm];
}
