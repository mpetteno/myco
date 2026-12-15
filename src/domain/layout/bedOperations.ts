/*
 * A pasted bed: a copy at the first free position of the garden, under a name no other bed
 * has. Its areas, pattern entries and mulch layers get identifiers of their own. Null when the
 * garden has no room for it.
 * See docs/planting.md, "Lay out the garden".
 */

import { copyAreaPlan } from './areaPlan';
import { findFreePosition } from './bed';
import type { Bed, BedCopy, LayoutFootprint } from './bed';
import { canResizeBed } from './bedResize';
import type { GardenDimensions } from './garden';

export function getPastedBed(
  copied: BedCopy,
  garden: GardenDimensions,
  beds: readonly Bed[],
  { id, obstacles = beds }: { readonly id: string; readonly obstacles?: readonly LayoutFootprint[] },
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
