/*
 * How many cares are to do in each of some places of a garden, for a screen that says so beside
 * the plantings it lists: the care due now and in the next days, as a list of care to do shows
 * it (useCareDue.ts), without the care an activity already plans. Worked out on every draw and
 * never stored. See docs/activities.md, "Care after planting".
 */

import { useQuery } from '@tanstack/react-query';

import { careRows } from '@/domain/calendar/careDue';
import type { CarePlace } from '@/domain/calendar/careDue';
import { careMarksQuery } from '@/features/calendar/api/queries';
import type { CareGarden } from '@/features/calendar/types/careDue';
import { referenceRead } from '@/features/catalogue/api/queries';
import { useWithPlantCatalogue } from '@/features/catalogue/hooks/useWithPlantCatalogue';

import { careListedUntil } from './useCareDue';

/**
 * The care to do in each of `places`, in their order: none for a place that is not given, without
 * a garden, and until the catalogue and the garden's choices are read.
 */
export function useCareCounts(garden: CareGarden | null, places: readonly (CarePlace | undefined)[]): number[] {
  const asked = !!garden && places.some(Boolean);
  const marks = useQuery({ ...careMarksQuery(garden?.id ?? ''), enabled: asked }).data;
  const references = useWithPlantCatalogue(referenceRead, { enabled: asked }).data;
  if (!garden || !marks || !references) return places.map(() => 0);
  const until = careListedUntil(garden.today);
  return places.map((place) =>
    place
      ? careRows({ ...garden, rules: references.care_rules, marks, place }).filter(
          ({ state, date }) => state !== 'planned' && date <= until,
        ).length
      : 0,
  );
}
