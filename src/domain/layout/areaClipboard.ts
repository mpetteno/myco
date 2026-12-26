/*
 * An area pasted into a bed: a copy with identifiers of its own, placed at the first free
 * position. Null when the bed has no room for it or could not be saved with it.
 * See docs/planting.md, "Lay out the garden".
 */

import { copyAreaPlan } from './areaPlan';
import type { AreaPlan, PlanArea } from './areaPlan';
import { validateAreaPlan } from './areaPlanValidation';
import { findFreePosition } from './bed';
import type { Bed } from './bed';

export function pastedArea(copied: PlanArea, bed: Bed, plan: AreaPlan): PlanArea | null {
  const position = findFreePosition(copied, bed, plan.areas);
  if (!position) return null;
  const area = { ...copyAreaPlan({ ...plan, areas: [copied] }).areas[0], ...position };
  const next = { ...plan, areas: [...plan.areas, area] };
  return validateAreaPlan(next, bed) ? null : area;
}
