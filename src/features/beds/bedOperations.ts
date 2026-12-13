import { copyAreaPlan } from '@/features/area-editor/areaPlan';
import type { GardenDimensions } from '@/features/garden/garden';

import { findFreePosition } from './bed';
import type { Bed, BedCopy, LayoutFootprint } from './bed';
import { canResizeBed } from './bedResize';

export function getPastedBed(
  copied: BedCopy,
  garden: GardenDimensions,
  beds: Bed[],
  id: string,
  obstacles: readonly LayoutFootprint[] = beds,
): Bed | null {
  const baseName = `${copied.name} copy`;
  let name = baseName;
  let suffix = 2;
  while (beds.some((bed) => bed.name === name)) name = `${baseName} ${suffix++}`;

  const details = { ...copied, name };
  const position = findFreePosition(details, garden, obstacles);
  if (!position) return null;
  const pasted = {
    ...details,
    ...position,
    id,
    ...(copied.areaPlan ? { areaPlan: copyAreaPlan(copied.areaPlan) } : {}),
  };
  return canResizeBed(pasted, garden, obstacles) ? pasted : null;
}
