import { findFreePosition } from '@/features/beds/bed';
import type { Bed } from '@/features/beds/bed';

import { copyAreaPlan, MAX_AREAS } from './areaPlan';
import type { BedAreaPlan, PlanArea } from './areaPlan';
import { validateAreaPlan } from './areaPlanValidation';

export function getPastedArea(copied: PlanArea, bed: Bed, plan: BedAreaPlan): PlanArea | null {
  if (plan.areas.length >= MAX_AREAS) return null;
  const position = findFreePosition(copied, bed, plan.areas);
  if (!position) return null;
  const area = { ...copyAreaPlan({ ...plan, areas: [copied] }).areas[0], ...position };
  const next = { ...plan, areas: [...plan.areas, area] };
  return validateAreaPlan(next, bed) ? null : area;
}
