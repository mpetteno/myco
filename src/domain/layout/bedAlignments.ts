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

export function getBedAlignments(bed: Bed, garden: GardenDimensions, beds: readonly Bed[]): BedAlignment[] {
  const alignments: BedAlignment[] = [];
  const references = [
    { id: 'garden-border', xCm: 0, yCm: 0, ...garden },
    ...beds.filter((other) => other.id !== bed.id),
  ];

  for (const axis of ['vertical', 'horizontal'] as const) {
    const start = axis === 'vertical' ? bed.xCm : bed.yCm;
    const size = axis === 'vertical' ? bed.widthCm : bed.lengthCm;
    const positions = new Set<number>();
    for (const reference of references) {
      const otherStart = axis === 'vertical' ? reference.xCm : reference.yCm;
      const otherSize = axis === 'vertical' ? reference.widthCm : reference.lengthCm;
      for (const edge of [start, start + size]) {
        if (edge === otherStart || edge === otherStart + otherSize) positions.add(edge);
      }
      if (start + size / 2 === otherStart + otherSize / 2) positions.add(start + size / 2);
    }
    for (const positionCm of positions) alignments.push({ axis, positionCm });
  }
  return alignments;
}
