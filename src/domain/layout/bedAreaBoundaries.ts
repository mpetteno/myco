/*
 * The lines that separate the areas of a bed, as segments [x1, y1, x2, y2] in cm from the
 * bed's top-left corner. An edge on the bed's own outline is left out, and edges that meet or
 * overlap on one line become one segment, so a shared edge is drawn once.
 * See docs/areas.md.
 */

import type { Bed } from './bed';
import type { LineDirection } from './geometry';

export type AreaBoundarySegment = [number, number, number, number];

/** Internal rectangle edges only; merge shared and partially shared edges so
 * adjacent areas have one separation line and the bed keeps its own outline. */
export function bedAreaBoundaries(bed: Bed): AreaBoundarySegment[] {
  const areas = bed.areaPlan?.areas ?? [];
  const edges = new Map<string, { vertical: boolean; position: number; spans: [number, number][] }>();
  const add = (direction: LineDirection, position: number, start: number, end: number) => {
    const vertical = direction === 'vertical';
    const across = vertical ? bed.widthCm : bed.lengthCm,
      along = vertical ? bed.lengthCm : bed.widthCm;
    if (![position, start, end].every(Number.isFinite) || position <= 0 || position >= across) return;
    const near = Math.max(0, start),
      far = Math.min(along, end);
    if (far <= near) return;
    const key = `${vertical ? 'x' : 'y'}:${position}`,
      edge = edges.get(key) ?? { vertical, position, spans: [] };
    edge.spans.push([near, far]);
    edges.set(key, edge);
  };
  for (const area of areas) {
    add('vertical', area.xCm, area.yCm, area.yCm + area.lengthCm);
    add('vertical', area.xCm + area.widthCm, area.yCm, area.yCm + area.lengthCm);
    add('horizontal', area.yCm, area.xCm, area.xCm + area.widthCm);
    add('horizontal', area.yCm + area.lengthCm, area.xCm, area.xCm + area.widthCm);
  }
  return [...edges.values()].flatMap(({ vertical, position, spans }) => {
    const merged: [number, number][] = [];
    for (const [start, end] of spans.sort((a, b) => a[0] - b[0])) {
      const previous = merged.at(-1);
      if (previous && start <= previous[1]) previous[1] = Math.max(previous[1], end);
      else merged.push([start, end]);
    }
    return merged.map(([start, end]): AreaBoundarySegment =>
      vertical ? [position, start, position, end] : [start, position, end, position],
    );
  });
}
