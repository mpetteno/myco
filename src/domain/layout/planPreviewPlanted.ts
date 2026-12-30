/*
 * What of a drawn plan is in the ground: crops still waiting for their transplant and
 * positions not recorded as occupied are left out of the plants, and are empty places while others
 * of their area still stand. A plant that died or came to the end of its cycle stands until it is
 * taken out. See docs/areas.md.
 */

import type { PatternRowArea } from './areaPlan';
import { GRID_SIZE_CM } from './garden';
import type { AreaCount, CropCount, PatternPoint, PatternRegion, PatternRows } from './planPreviewRows';
import { spentOf } from './spentPlants';
import type { SpentMarks } from './spentPlants';

// A plant stands in the middle of the grid cell it takes.
const HALF_CELL_CM = GRID_SIZE_CM / 2;

type PlantKey = { readonly areaId: string; readonly componentId: string };

// What an area tells of its plants: the positions planted, those a draft takes out, the spent ones.
type Told = {
  readonly planted?: ReadonlySet<string>;
  readonly removed?: ReadonlySet<string>;
  readonly spent?: SpentMarks;
};

// The plants of one crop that stand, living and spent.
type Standing = { living: number; dead: number; finished: number };

// The rows of an area with a plant standing, and its plants by crop.
type AreaStanding = { rows: Set<number>; components: Map<string, Standing> };

/**
 * Drops what is not in the ground: positions not recorded as occupied, and those a draft takes
 * out. A crop with only some positions left keeps a region per plant. A plant that stands spent
 * keeps its place, with its state, and is counted apart from the living.
 */
export function plantedOnly(result: PatternRows, areas: readonly PatternRowArea[]): PatternRows {
  const told = new Map(areas.flatMap((area) => (tells(area) ? [[area.id, toldBy(area)] as const] : [])));
  if (!told.size) return result;
  const stands = ({ areaId, positionId }: PatternPoint) => {
    const area = told.get(areaId);
    return !area || ((area.planted?.has(positionId) ?? true) && !area.removed?.has(positionId));
  };
  const points = result.points.filter(stands).map((point) => {
    const state = told.get(point.areaId)?.spent?.[point.positionId];
    return state ? { ...point, state } : point;
  });
  const standing = countStanding(points, told);
  const full = fullComponents(result.counts, standing, told);
  return {
    ...result,
    points,
    emptyPlaces: result.points.filter((point) => standing.has(point.areaId) && !stands(point)),
    rowGuides: result.rowGuides.filter(full),
    regions: [
      ...result.regions.filter(full),
      ...plantRegions(
        points.filter((point) => !full(point)),
        areas,
      ),
    ],
    warnings: result.warnings.filter(({ areaId, componentIds }) =>
      componentIds.every((componentId) => full({ areaId, componentId })),
    ),
    counts: result.counts.map((count) =>
      told.has(count.areaId) ? standingCount(count, standing.get(count.areaId)) : count,
    ),
  };
}

const tells = (area: PatternRowArea) =>
  !!(area.occupiedPlantPositions ?? area.removedPlantPositions ?? area.spentPlantPositions);

const toldBy = (area: PatternRowArea): Told => ({
  planted: area.occupiedPlantPositions && new Set(area.occupiedPlantPositions),
  removed: area.removedPlantPositions && new Set(area.removedPlantPositions),
  spent: area.spentPlantPositions,
});

// Whether every position of a crop of an area holds a plant; true for an area that tells nothing.
function fullComponents(
  counts: readonly AreaCount[],
  standing: ReadonlyMap<string, AreaStanding>,
  told: ReadonlyMap<string, Told>,
): (key: PlantKey) => boolean {
  const positions = new Map(
    counts.map((count) => [
      count.areaId,
      new Map(count.components.map((component) => [component.componentId, component.plants])),
    ]),
  );
  return ({ areaId, componentId }) => {
    const plants = standing.get(areaId)?.components.get(componentId);
    return (
      !told.has(areaId) ||
      positions.get(areaId)?.get(componentId) === (plants ? plants.living + plants.dead + plants.finished : undefined)
    );
  };
}

function countStanding(points: readonly PatternPoint[], told: ReadonlyMap<string, Told>): Map<string, AreaStanding> {
  const counts = new Map<string, AreaStanding>();
  for (const point of points) {
    if (!told.has(point.areaId)) continue;
    const area = counts.get(point.areaId) ?? { rows: new Set<number>(), components: new Map<string, Standing>() };
    const plants = area.components.get(point.componentId) ?? { living: 0, dead: 0, finished: 0 };
    plants[point.state ?? 'living']++;
    area.rows.add(point.rowIndex);
    area.components.set(point.componentId, plants);
    counts.set(point.areaId, area);
  }
  return counts;
}

function standingCount(count: AreaCount, area: AreaStanding | undefined): AreaCount {
  const components = count.components.flatMap((component): CropCount[] => {
    const plants = area?.components.get(component.componentId);
    return plants ? [{ ...component, plants: plants.living, ...spentOf(plants.dead, plants.finished) }] : [];
  });
  const total = (kind: keyof Standing) =>
    [...(area?.components.values() ?? [])].reduce((sum, plants) => sum + plants[kind], 0);
  return {
    ...count,
    rows: area?.rows.size ?? 0,
    components,
    plants: total('living'),
    ...spentOf(total('dead'), total('finished')),
  };
}

// One grid cell around each plant, kept inside its area.
function plantRegions(points: readonly PatternPoint[], areas: readonly PatternRowArea[]): PatternRegion[] {
  const byId = new Map(areas.map((area) => [area.id, area]));
  return points.flatMap(({ xCm, yCm, areaId, componentId, crop }) => {
    const area = byId.get(areaId);
    if (!area) return [];
    const left = Math.max(area.xCm, xCm - HALF_CELL_CM),
      top = Math.max(area.yCm, yCm - HALF_CELL_CM);
    return [
      {
        areaId,
        componentId,
        crop,
        xCm: left,
        yCm: top,
        widthCm: Math.min(area.xCm + area.widthCm, xCm + HALF_CELL_CM) - left,
        lengthCm: Math.min(area.yCm + area.lengthCm, yCm + HALF_CELL_CM) - top,
      },
    ];
  });
}
