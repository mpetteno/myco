/*
 * The distances the bed editor's canvas draws for the selected row area, in cm. Where another
 * row area faces an edge, the distance to that edge gives way to the whole gap between the
 * facing plants of the two areas; an area standing in between blocks the guide.
 * See docs/areas.md, "Editor".
 */

import type { AreaMeasurement } from './areaMeasurements';
import { areaMeasurements } from './areaMeasurements';
import type { PatternRowArea } from './areaPlan';
import type { LayoutFootprint } from './bed';
import { facing } from './geometry';
import type { PlanPreview } from './planPreview';
import type { ClearanceSide } from './plantClearances';

type Extents = Record<ClearanceSide, number>;

const axes = {
  left: { axis: 'xCm', opposite: 'right' },
  right: { axis: 'xCm', opposite: 'left' },
  top: { axis: 'yCm', opposite: 'bottom' },
  bottom: { axis: 'yCm', opposite: 'top' },
} as const;

// A stretch of one side facing the area `id`, with that area's outermost plants.
type Stretch = { id: string; startCm: number; endCm: number; plants: Extents };

/** Canvas-only distances. Keep areaMeasurements' individual border clearances
 * unchanged for the fields and recaps. Across a neighbouring area, draw the full
 * normal gap between facing plant envelopes, including any space between areas.
 * `obstacles` are the plan's areas, which stand between a row area and the next. */
export function rowAreaGapGuides(
  area: PatternRowArea,
  preview: PlanPreview,
  obstacles: readonly LayoutFootprint[],
): AreaMeasurement[] {
  const individual = areaMeasurements(area, preview);
  if (!individual.length) return individual;
  const extents = plantExtents(preview);
  const selected = extents.get(area.id);
  if (!selected) return individual;
  const sides: Record<string, ClearanceSide> =
    area.rowDirection === 'width'
      ? { 'row-start': 'top', 'row-end': 'bottom', 'plant-start': 'left', 'plant-end': 'right' }
      : { 'row-start': 'left', 'row-end': 'right', 'plant-start': 'top', 'plant-end': 'bottom' };
  return individual.flatMap((measurement) => {
    const side = sides[measurement.id];
    if (measurement.kind !== 'border' || !side) return [measurement];
    const facing = facingStretches(area, side, obstacles, extents);
    if (!facing.length) return [measurement];
    return facing.map((neighbor) => areaGap(side, neighbor, selected, neighbor.plants));
  });
}

// The outermost plants of each area, by side.
function plantExtents(preview: PlanPreview): Map<string, Extents> {
  const extents = new Map<string, Extents>();
  for (const point of preview.points) {
    const id = point.areaId;
    const bounds = extents.get(id) ?? { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    bounds.left = Math.min(bounds.left, point.xCm);
    bounds.right = Math.max(bounds.right, point.xCm);
    bounds.top = Math.min(bounds.top, point.yCm);
    bounds.bottom = Math.max(bounds.bottom, point.yCm);
    extents.set(id, bounds);
  }
  return extents;
}

// The stretches of one side faced by a planted area, each by the nearest rectangle in front.
function facingStretches(
  area: PatternRowArea,
  side: ClearanceSide,
  obstacles: readonly LayoutFootprint[],
  extents: ReadonlyMap<string, Extents>,
): Stretch[] {
  const candidates = facingCandidates(area, side, obstacles);
  // Partition partial shared edges so a nearer rectangle, including broadcast
  // or unplanted ground, blocks guides to a crop behind it.
  const boundaries = [...new Set(candidates.flatMap((candidate) => [candidate.startCm, candidate.endCm]))].sort(
    (a, b) => a - b,
  );
  const stretches: Stretch[] = [];
  for (let index = 1; index < boundaries.length; index++) {
    const startCm = boundaries[index - 1],
      endCm = boundaries[index],
      midCm = (startCm + endCm) / 2;
    const visible = candidates
      .filter((candidate) => candidate.startCm < midCm && candidate.endCm > midCm)
      .sort((a, b) => a.gapCm - b.gapCm || a.other.id.localeCompare(b.other.id))[0];
    const plants = visible && extents.get(visible.other.id);
    if (!plants) continue;
    const previous = stretches.at(-1);
    if (previous?.id === visible.other.id && previous.endCm === startCm) previous.endCm = endCm;
    else stretches.push({ id: visible.other.id, startCm, endCm, plants });
  }
  return stretches;
}

// The rectangles in front of one side, with their gap and the stretch they share with it.
function facingCandidates(
  area: PatternRowArea,
  side: ClearanceSide,
  obstacles: readonly LayoutFootprint[],
): { other: LayoutFootprint; gapCm: number; startCm: number; endCm: number }[] {
  return obstacles.flatMap((other) => {
    const faced = other.id === area.id ? null : facing(area, other, side);
    return faced ? [{ other, gapCm: faced.gapCm, startCm: faced.startCm, endCm: faced.endCm }] : [];
  });
}

// The whole gap from the selected area's plants to the facing area's, at the middle of the stretch.
function areaGap(side: ClearanceSide, neighbor: Stretch, selected: Extents, other: Extents): AreaMeasurement {
  const axis = axes[side];
  const across = (neighbor.startCm + neighbor.endCm) / 2;
  const point = (normal: number) => (axis.axis === 'xCm' ? { xCm: normal, yCm: across } : { xCm: across, yCm: normal });
  const start = point(selected[side]),
    end = point(other[axis.opposite]);
  return {
    id: `area-gap:${side}:${neighbor.id}:${neighbor.startCm}`,
    kind: 'area-gap' as const,
    start,
    end,
    distanceCm: Math.abs(end.xCm - start.xCm) + Math.abs(end.yCm - start.yCm),
    recommendedCm: null,
    warning: false,
  };
}
