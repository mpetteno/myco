/*
 * What of a drawn plan is in the ground: crops still waiting for their transplant and
 * positions not recorded as occupied are left out of the preview. See docs/areas.md.
 */

import type { PatternRowArea } from './areaPlan';
import { GRID_SIZE_CM } from './garden';
import type { PatternPreview, PatternPoint, PatternRegion } from './patternGeometry';
import { plantSelectionKey } from './plantingPlan';
import { patternComponents } from './rowPattern';

// A plant stands in the middle of the grid cell it takes.
const HALF_CELL_CM = GRID_SIZE_CM / 2;

type PlantKey = { readonly areaId: string; readonly componentId: string };

type OccupiedCount = { rows: Set<number>; components: Map<string, number> };

/**
 * Drops what is not in the ground: crops still waiting for their transplant, and positions
 * not recorded as occupied. A crop with only some positions left keeps a region per plant.
 */
export function withoutUnplanted(result: PatternPreview, areas: readonly PatternRowArea[]): PatternPreview {
  const pending = pendingComponents(areas);
  const occupied = new Map(
    areas.flatMap((area) =>
      area.occupiedPlantPositions === undefined ? [] : [[area.id, new Set(area.occupiedPlantPositions)] as const],
    ),
  );
  if (!pending.size && !occupied.size) return result;
  const planted = ({ areaId, componentId }: PlantKey) => !pending.get(areaId)?.has(componentId);
  const points = result.points.filter(
    (point) => planted(point) && (occupied.get(point.areaId)?.has(point.positionId) ?? true),
  );
  const occupiedCounts = countOccupied(points, occupied);
  const fullCounts = new Map(
    result.counts.map((count) => [
      count.areaId,
      new Map(count.components.map((component) => [component.componentId, component.plants])),
    ]),
  );
  const fullComponent = ({ areaId, componentId }: PlantKey) =>
    planted({ areaId, componentId }) &&
    (!occupied.has(areaId) ||
      fullCounts.get(areaId)?.get(componentId) === occupiedCounts.get(areaId)?.components.get(componentId));
  const partial = points.filter((point) => occupied.has(point.areaId) && !fullComponent(point));
  return {
    ...result,
    points,
    rowGuides: result.rowGuides.filter(fullComponent),
    regions: [...result.regions.filter(fullComponent), ...plantRegions(partial, areas)],
    warnings: result.warnings.filter(({ areaId, componentIds }) =>
      componentIds.every((componentId) => fullComponent({ areaId, componentId })),
    ),
    counts: result.counts.map((count) => {
      if (occupied.has(count.areaId)) return occupiedCount(count, occupiedCounts.get(count.areaId));
      if (!pending.has(count.areaId)) return count;
      const components = count.components.filter(({ componentId }) => planted({ areaId: count.areaId, componentId }));
      return { ...count, components, plants: components.reduce((total, component) => total + component.plants, 0) };
    }),
  };
}

// The crops of each area still waiting to be transplanted.
function pendingComponents(areas: readonly PatternRowArea[]): Map<string, Set<string>> {
  return new Map(
    areas
      .filter((area) => area.pendingTransplantCropKeys?.length)
      .map((area) => [
        area.id,
        new Set(
          patternComponents(area.pattern)
            .filter(({ plant }) => area.pendingTransplantCropKeys?.includes(plantSelectionKey(plant)))
            .map(({ id }) => id),
        ),
      ]),
  );
}

function countOccupied(
  points: readonly PatternPoint[],
  occupied: ReadonlyMap<string, ReadonlySet<string>>,
): Map<string, OccupiedCount> {
  const counts = new Map<string, OccupiedCount>();
  for (const point of points) {
    if (!occupied.has(point.areaId)) continue;
    const item = counts.get(point.areaId) ?? { rows: new Set<number>(), components: new Map<string, number>() };
    item.rows.add(point.rowIndex);
    item.components.set(point.componentId, (item.components.get(point.componentId) ?? 0) + 1);
    counts.set(point.areaId, item);
  }
  return counts;
}

function occupiedCount(
  count: PatternPreview['counts'][number],
  item: OccupiedCount | undefined,
): PatternPreview['counts'][number] {
  const components = count.components.flatMap((component) => {
    const plants = item?.components.get(component.componentId);
    return plants ? [{ ...component, plants }] : [];
  });
  return {
    ...count,
    rows: item?.rows.size ?? 0,
    components,
    plants: components.reduce((total, component) => total + component.plants, 0),
  };
}

// One grid cell around each plant, kept inside its area.
function plantRegions(points: readonly PatternPoint[], areas: readonly PatternRowArea[]): PatternRegion[] {
  const byId = new Map(areas.map((area) => [area.id, area]));
  return points.flatMap(({ xCm, yCm, areaId, componentId, plant }) => {
    const area = byId.get(areaId);
    if (!area) return [];
    const left = Math.max(area.xCm, xCm - HALF_CELL_CM),
      top = Math.max(area.yCm, yCm - HALF_CELL_CM);
    return [
      {
        areaId,
        componentId,
        plant,
        xCm: left,
        yCm: top,
        widthCm: Math.min(area.xCm + area.widthCm, xCm + HALF_CELL_CM) - left,
        lengthCm: Math.min(area.yCm + area.lengthCm, yCm + HALF_CELL_CM) - top,
      },
    ];
  });
}
