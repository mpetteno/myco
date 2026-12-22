/*
 * A pasted bed: a copy at the first free position of the garden, under a name no other bed
 * has, in the language it is given, cut so it fits the name limit. Its areas, pattern components and mulch layers get identifiers
 * of their own. Null when the garden has no room for it.
 * See docs/planting.md, "Lay out the garden".
 */

import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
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
  let name = copyName(copied.name, '', t);
  let suffix = 2;
  while (beds.some((bed) => bed.name === name)) name = copyName(copied.name, ` ${suffix++}`, t);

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

// The copy's name with its suffix, the source name cut at the end when the whole would pass the limit.
function copyName(source: string, suffix: string, t: Translator): string {
  const named = (name: string) => `${t('editor.bedCopyName', { name })}${suffix}`;
  const over = named(source).length - MAX_NAME_LENGTH;
  return over > 0 ? named(source.slice(0, Math.max(0, source.length - over)).trimEnd()) : named(source);
}
