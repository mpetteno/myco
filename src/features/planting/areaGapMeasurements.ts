import { rowAreas } from '../area-editor/areaPlan';
import type { BedAreaPlan } from '../area-editor/areaPlan';
import type { PatternRowArea } from '../area-editor/areaPlanV6';
import type { BedBounds } from '../beds/bed';
import type { GardenDimensions } from '../garden/garden';
import type { AreaMeasurement } from './areaMeasurements';
import { getAreaMeasurements } from './areaMeasurements';
import { previewPlanting } from './plantingGeometry';

type Rectangle = BedBounds & { id: string };
type Side = 'left' | 'right' | 'top' | 'bottom';
type Extents = Record<Side, number>;
const axes = {
  left: { axis: 'xCm', size: 'widthCm', perp: 'yCm', perpSize: 'lengthCm', near: true, opposite: 'right' },
  right: { axis: 'xCm', size: 'widthCm', perp: 'yCm', perpSize: 'lengthCm', near: false, opposite: 'left' },
  top: { axis: 'yCm', size: 'lengthCm', perp: 'xCm', perpSize: 'widthCm', near: true, opposite: 'bottom' },
  bottom: { axis: 'yCm', size: 'lengthCm', perp: 'xCm', perpSize: 'widthCm', near: false, opposite: 'top' },
} as const;

/** Canvas-only distances. Keep getAreaMeasurements' individual border clearances
 * unchanged for the fields and recaps. Across a neighbouring area, draw the full
 * normal gap between facing plant envelopes, including any space between areas. */
export function getEditorAreaMeasurements(
  plan: BedAreaPlan,
  area: PatternRowArea,
  bed: GardenDimensions,
  obstacles: readonly Rectangle[] = rowAreas(plan),
): AreaMeasurement[] {
  const individual = getAreaMeasurements(plan, area, bed);
  if (!individual.length) return individual;
  const preview = previewPlanting(plan, bed);
  if (preview.error) return individual;
  const rows = rowAreas(plan);
  const extents = new Map<string, Extents>();
  for (const point of preview.points) {
    const id = rows[point.areaIndex].id;
    const bounds = extents.get(id) ?? { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    bounds.left = Math.min(bounds.left, point.xCm);
    bounds.right = Math.max(bounds.right, point.xCm);
    bounds.top = Math.min(bounds.top, point.yCm);
    bounds.bottom = Math.max(bounds.bottom, point.yCm);
    extents.set(id, bounds);
  }
  const selected = extents.get(area.id);
  if (!selected) return individual;
  const sides: Record<string, Side> =
    area.rowDirection === 'width'
      ? { 'row-start': 'top', 'row-end': 'bottom', 'plant-start': 'left', 'plant-end': 'right' }
      : { 'row-start': 'left', 'row-end': 'right', 'plant-start': 'top', 'plant-end': 'bottom' };
  return individual.flatMap((measurement) => {
    const side = sides[measurement.id];
    if (measurement.kind !== 'border' || !side) return [measurement];
    const axis = axes[side];
    const candidates = obstacles
      .filter((other) => other.id !== area.id)
      .map((other) => ({
        other,
        gap: axis.near
          ? area[axis.axis] - other[axis.axis] - other[axis.size]
          : other[axis.axis] - area[axis.axis] - area[axis.size],
        start: Math.max(area[axis.perp], other[axis.perp]),
        end: Math.min(area[axis.perp] + area[axis.perpSize], other[axis.perp] + other[axis.perpSize]),
      }))
      .filter((candidate) => candidate.gap >= 0 && candidate.end > candidate.start);
    // Partition partial shared edges so a nearer rectangle, including broadcast
    // or unplanted ground, blocks guides to a crop behind it.
    const boundaries = [...new Set(candidates.flatMap((candidate) => [candidate.start, candidate.end]))].sort(
      (a, b) => a - b,
    );
    const facing: { id: string; start: number; end: number }[] = [];
    for (let i = 1; i < boundaries.length; i++) {
      const start = boundaries[i - 1],
        end = boundaries[i],
        mid = (start + end) / 2;
      const visible = candidates
        .filter((candidate) => candidate.start < mid && candidate.end > mid)
        .sort((a, b) => a.gap - b.gap || a.other.id.localeCompare(b.other.id))[0];
      if (!visible || !extents.has(visible.other.id)) continue;
      const previous = facing.at(-1);
      if (previous?.id === visible.other.id && previous.end === start) previous.end = end;
      else facing.push({ id: visible.other.id, start, end });
    }
    if (!facing.length) return [measurement];
    return facing.map((neighbor) => {
      const across = (neighbor.start + neighbor.end) / 2,
        other = extents.get(neighbor.id)!;
      const point = (normal: number) =>
        axis.axis === 'xCm' ? { xCm: normal, yCm: across } : { xCm: across, yCm: normal };
      const start = point(selected[side]),
        end = point(other[axis.opposite]);
      return {
        id: `area-gap:${side}:${neighbor.id}:${neighbor.start}`,
        kind: 'area-gap' as const,
        start,
        end,
        distanceCm: Math.abs(end.xCm - start.xCm) + Math.abs(end.yCm - start.yCm),
        recommendedCm: null,
        warning: false,
      };
    });
  });
}
