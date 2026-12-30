/*
 * The empty places of a draft: positions of a row area with no plant, drawn as faint rings while
 * other plants of the area stand. A draft plants one again by having a plant at it, and Plan draft
 * then has a transplant, or a sowing, of those places alone.
 * See docs/areas.md, "Planting empty places again".
 */

import type { AreaPlan, PlanArea } from './areaPlan';
import type { PatternPoint } from './planPreviewRows';

/** One place of a bed: its area, and its position there. */
export type EmptyPlace = Pick<PatternPoint, 'areaId' | 'positionId'>;

/**
 * The empty places a draft can plant again, of those its drawing shows: not where it takes a plant
 * out that still stands in the garden as `recorded`, which is to take out first.
 */
export function replantablePlaces<Place extends EmptyPlace>(
  plan: AreaPlan,
  places: readonly Place[],
  recorded: readonly PlanArea[] = [],
): Place[] {
  const waiting = new Map(plan.areas.map((area) => [area.id, plantsToTakeOut(area, recorded)] as const));
  return places.filter(({ areaId, positionId }) => !waiting.get(areaId)?.has(positionId));
}

/**
 * A row area with a plant at these of its empty places too. `all` are the positions of its rows, in
 * their order: an area with a plant at each of them lists none.
 */
export function withReplantedPlaces(area: PlanArea, positions: readonly string[], all: readonly string[]): PlanArea {
  if (area.kind !== 'rows' || !positions.length) return area;
  const { occupiedPlantPositions: planted = all, removedPlantPositions: removed = [], ...rest } = area;
  const chosen = new Set(positions);
  const occupied = new Set([...planted, ...positions]);
  const planned = all.filter((position) => occupied.has(position));
  const takenOut = removed.filter((position) => !chosen.has(position));
  return {
    ...rest,
    ...(planned.length < all.length && { occupiedPlantPositions: planned }),
    ...(takenOut.length > 0 && { removedPlantPositions: takenOut }),
  };
}

// The plants a draft takes out of an area that stand in the garden as recorded.
function plantsToTakeOut(area: PlanArea, recorded: readonly PlanArea[]): ReadonlySet<string> {
  const known = recorded.find(({ id }) => id === area.id);
  if (area.kind !== 'rows' || known?.kind !== 'rows') return new Set();
  const standing = known.occupiedPlantPositions && new Set(known.occupiedPlantPositions);
  return new Set(area.removedPlantPositions?.filter((position) => standing?.has(position) ?? true));
}
