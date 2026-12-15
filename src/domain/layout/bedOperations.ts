/*
 * A pasted bed: a copy at the first free position of the garden, under a name no other bed
 * has, in the language it is given. Its areas, pattern entries and mulch layers get identifiers
 * of their own. Null when the garden has no room for it.
 * See docs/planting.md, "Lay out the garden".
 */

import { english } from '@/shared/i18n/i18n';
import type { Translator } from '@/shared/i18n/i18n';

import { copyAreaPlan } from './areaPlan';
import { findFreePosition } from './bed';
import type { Bed, BedCopy, LayoutFootprint } from './bed';
import { canResizeBed } from './bedResize';
import type { GardenDimensions } from './garden';

export function getPastedBed(
  copied: BedCopy,
  garden: GardenDimensions,
  beds: readonly Bed[],
  {
    id,
    obstacles = beds,
    t = english,
  }: { readonly id: string; readonly obstacles?: readonly LayoutFootprint[]; readonly t?: Translator },
): Bed | null {
  const baseName = t('editor.bedCopyName', { name: copied.name });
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
