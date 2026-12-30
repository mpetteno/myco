/*
 * Moving or resizing one area of a bed. A growing edge takes space from the areas on that
 * side, which keep their far edges; a move onto another area is refused and a shrink leaves
 * free space. The change is all or nothing: null when any area would no longer fit.
 * See docs/planting.md, "Using the bed editor".
 */

import type { AreaPlan, PlanArea } from './areaPlan';
import { validateAreaPlan } from './areaPlanValidation';
import { fitsWhereItStands } from './bedResize';
import type { SizeCm } from './garden';
import type { RectCm } from './geometry';
import { overlaps } from './geometry';
import { withPlantsInPlace } from './lockedPlants';

type Area = RectCm & { readonly id: string };

const NO_AREAS: ReadonlySet<string> = new Set();

/**
 * An expanding edge takes space from neighbours on that side. Their opposite
 * edges stay fixed; shrinking never moves an unrelated area or creates a gap.
 */
export function resizeAreas<T extends Area>(areas: readonly T[], id: string, bounds: RectCm, bed: SizeCm): T[] | null {
  const source = areas.find((area) => area.id === id);
  if (!source) return null;
  const next = { ...source, xCm: bounds.xCm, yCm: bounds.yCm, widthCm: bounds.widthCm, lengthCm: bounds.lengthCm };
  if (!fitsWhereItStands({ ...next, name: '' }, bed, [])) return null;
  const moving = next.widthCm === source.widthCm && next.lengthCm === source.lengthCm;
  const result: T[] = [];
  for (const area of areas) {
    if (area.id === id) {
      result.push(next);
      continue;
    }
    if (!overlaps(next, area)) {
      result.push(area);
      continue;
    }
    if (moving) return null;
    let left = area.xCm,
      top = area.yCm;
    let right = left + area.widthCm,
      bottom = top + area.lengthCm;
    if (next.xCm < source.xCm && right <= source.xCm) right = next.xCm;
    if (next.yCm < source.yCm && bottom <= source.yCm) bottom = next.yCm;
    if (next.xCm + next.widthCm > source.xCm + source.widthCm && left >= source.xCm + source.widthCm)
      left = next.xCm + next.widthCm;
    if (next.yCm + next.lengthCm > source.yCm + source.lengthCm && top >= source.yCm + source.lengthCm)
      top = next.yCm + next.lengthCm;
    const smaller = { ...area, xCm: left, yCm: top, widthCm: right - left, lengthCm: bottom - top };
    if (!fitsWhereItStands({ ...smaller, name: '' }, bed, []) || overlaps(next, smaller)) return null;
    result.push(smaller);
  }
  return result;
}

/**
 * The areas of a plan after one of them takes the place and size of `next`, or null when the result could not be saved. The
 * plants of the `locked` areas stay where they are, also when a neighbour takes their ground.
 */
export function resizePlanAreas(
  plan: AreaPlan,
  next: Area,
  bed: SizeCm,
  locked: ReadonlySet<string> = NO_AREAS,
): PlanArea[] | null {
  const resized = resizeAreas(plan.areas, next.id, next, bed);
  if (!resized) return null;
  const areas: PlanArea[] = [];
  for (const [index, area] of resized.entries()) {
    const before = plan.areas[index];
    const kept =
      locked.has(area.id) && area.kind === 'rows' && before.kind === 'rows'
        ? withPlantsInPlace(before, area, bed)
        : area;
    if (!kept) return null;
    areas.push(kept);
  }
  return validateAreaPlan({ ...plan, areas }, bed) ? null : areas;
}
