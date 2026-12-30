/*
 * The empty places chosen to plant again, in the bed editor of a draft: tapped one by one on the
 * drawing, or all those of the areas touched, or of the whole bed while none is.
 * See docs/areas.md, "Planting empty places again".
 */

import type { EmptyPlace } from '@/domain/layout/emptyPlaces';
import type { PickedPositions } from '@/features/layout-editor/planting/utils/plantSelection';

/** The places chosen that are still empty: Undo can fill one, or take its area away. */
export function chosenPlaces(chosen: readonly EmptyPlace[] | undefined, empty: readonly EmptyPlace[]): EmptyPlace[] {
  return (chosen ?? []).filter((place) => empty.some((other) => samePlace(place, other)));
}

/** The places chosen with one more, or without it when it was chosen. */
export function toggledPlace(chosen: readonly EmptyPlace[], { areaId, positionId }: EmptyPlace): EmptyPlace[] {
  const place = { areaId, positionId };
  return chosen.some((other) => samePlace(place, other))
    ? chosen.filter((other) => !samePlace(place, other))
    : [...chosen, place];
}

/** Every empty place of the areas that have one chosen, or of the bed while none has. */
export function everyPlace(chosen: readonly EmptyPlace[], empty: readonly EmptyPlace[]): EmptyPlace[] {
  const touched = new Set(chosen.map(({ areaId }) => areaId));
  return empty
    .filter(({ areaId }) => !touched.size || touched.has(areaId))
    .map(({ areaId, positionId }) => ({ areaId, positionId }));
}

/** The positions chosen in each area that has some. */
export function placesByArea(chosen: readonly EmptyPlace[]): Map<string, string[]> {
  const areas = new Map<string, string[]>();
  for (const { areaId, positionId } of chosen) areas.set(areaId, [...(areas.get(areaId) ?? []), positionId]);
  return areas;
}

/** The places chosen as the drawing marks them. */
export const pickedPlaces = (chosen: readonly EmptyPlace[]): PickedPositions =>
  new Map([...placesByArea(chosen)].map(([areaId, positions]) => [areaId, new Set(positions)]));

const samePlace = (one: EmptyPlace, other: EmptyPlace): boolean =>
  one.areaId === other.areaId && one.positionId === other.positionId;
