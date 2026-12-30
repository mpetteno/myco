/*
 * The order of the areas of a bed, which is their number wherever they are named: "Area 2" is the
 * second of the list. It follows the drawing: from the left of a bed as wide as it is long or
 * wider, and from the top of a longer one. Areas that start at the same place along that side go
 * by the other. The database keeps the same order in private.areas_in_place.
 * See docs/areas.md, "Area numbers".
 */

import { formatList } from '@/shared/i18n/lists';

import type { AreaPlan, PlanArea } from './areaPlan';
import type { Bed } from './bed';
import type { SizeCm } from './garden';

/** The plan with its areas in the order of the drawing of a bed of this size; the same plan when they are. */
export function planInPlace(plan: AreaPlan, bed: SizeCm): AreaPlan {
  const { areas } = plan;
  const inPlace = [...areas].sort((a, b) => placeBetween(a, b, bed));
  return inPlace.every((area, index) => area === areas[index]) ? plan : { ...plan, areas: inPlace };
}

/** The bed with its areas in the order of the drawing; the same bed when they are. */
export function bedInPlace(bed: Bed): Bed {
  if (!bed.areaPlan) return bed;
  const areaPlan = planInPlace(bed.areaPlan, bed);
  return areaPlan === bed.areaPlan ? bed : { ...bed, areaPlan };
}

/**
 * The numbers of some areas as a text says them, lowest first, in the language `locale`:
 * "1, 3 and 4". A title alone writes them another way (`areaNumbers`).
 */
export const areaNumberList = (numbers: readonly number[], locale: string): string =>
  formatList([...numbers].sort((a, b) => a - b).map(String), locale);

/**
 * The numbers of some areas among those of their bed, as titles and the place of a work show
 * them: "2–4, 6", which is short. The database keeps them with the work in the same words, and
 * says them anew when the areas change place (`private.area_numbers`). Nothing when one of them is
 * not there.
 */
export function areaNumbers(areaIds: readonly string[], ids: readonly string[]): string | undefined {
  return areaNumbersAmong([areaIds], ids);
}

/**
 * The numbers of some areas, each among those of the first bed that has it: the bed as a draft has
 * it, then as it was, where an area that goes keeps the number it had. Nothing when one is in neither.
 */
export function areaNumbersAmong(beds: readonly (readonly string[])[], ids: readonly string[]): string | undefined {
  const places = ids.map((id) => (beds.find((areaIds) => areaIds.includes(id))?.indexOf(id) ?? -1) + 1);
  const numbers = places.sort((a, b) => a - b);
  if (!numbers.length || numbers[0] === 0) return undefined;
  const runs: { first: number; last: number }[] = [];
  for (const number of numbers) {
    const run = runs.at(-1);
    if (run?.last === number - 1) run.last = number;
    else runs.push({ first: number, last: number });
  }
  return runs.map(({ first, last }) => (first === last ? `${first}` : `${first}–${last}`)).join(', ');
}

function placeBetween(a: PlanArea, b: PlanArea, { widthCm, lengthCm }: SizeCm): number {
  const across = a.xCm - b.xCm;
  const down = a.yCm - b.yCm;
  return widthCm >= lengthCm ? across || down : down || across;
}
