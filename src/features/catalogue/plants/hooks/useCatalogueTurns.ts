/*
 * What the catalogue says of an area planted a part at a time: how many turns and the days between
 * them, read with the shared reference data. See docs/areas.md, "Staggered planting".
 */

import { successionDays, successionTurns } from '@/domain/catalogue/cropGuidance';
import type { PatternRowArea } from '@/domain/layout/areaPlan';
import { patternComponents } from '@/domain/layout/rowPattern';
import { referenceRead } from '@/features/catalogue/api/queries';
import { useWithPlantCatalogue } from '@/features/catalogue/hooks/useWithPlantCatalogue';

/** The most turns and the longest interval of an area's crops, each null when the catalogue has none. */
export type CatalogueTurns = { readonly turns: number | null; readonly days: number | null };

/** Finds what the catalogue says of an area, undefined until it is read; it is read only when `needed`. */
export function useCatalogueTurns(needed: boolean): (area: PatternRowArea) => CatalogueTurns | undefined {
  const { data } = useWithPlantCatalogue(referenceRead, { enabled: needed });
  return (area) => {
    const crops = patternComponents(area.pattern).map(({ crop }) => crop);
    return data && { turns: successionTurns(data, crops), days: successionDays(data, crops) };
  };
}
