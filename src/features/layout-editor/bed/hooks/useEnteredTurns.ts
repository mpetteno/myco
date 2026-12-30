/*
 * The turns each area chosen would be planted in, from what the form for several areas holds: a number
 * left empty is the one the catalogue has for the crops of that area. The form tells them and the
 * drawing shows them before they are applied. See docs/areas.md, "Staggered planting".
 */

import type { PatternRowArea } from '@/domain/layout/areaPlan';
import { DEFAULT_SUCCESSION_TURNS } from '@/domain/layout/succession';
import type { Succession } from '@/domain/layout/succession';
import { useCatalogueTurns } from '@/features/catalogue/plants/hooks/useCatalogueTurns';
import type { CatalogueTurns } from '@/features/catalogue/plants/hooks/useCatalogueTurns';
import type { ChosenTogether } from '@/features/layout-editor/bed/hooks/useChosenTogether';

/** What the form makes of an area, and what the catalogue says of it. */
export type EnteredTurns = {
  readonly turnsOf: (area: PatternRowArea) => Succession;
  readonly catalogueOf: (area: PatternRowArea) => CatalogueTurns | undefined;
};

export function useEnteredTurns({ tool, entered }: ChosenTogether): EnteredTurns {
  const catalogueOf = useCatalogueTurns(tool === 'turns');
  return {
    turnsOf: (area) => ({ turns: catalogueOf(area)?.turns ?? DEFAULT_SUCCESSION_TURNS, ...entered.turns }),
    catalogueOf,
  };
}
