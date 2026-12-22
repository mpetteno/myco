/*
 * What grew where: the crops of the recorded gardens as rectangles of ground, in cm from the
 * garden's corner, with the days each one is seen. Ground is followed by position, never by bed
 * or area id, so history holds when a bed is moved, split or replaced. Surfaces are in cm².
 * See docs/suggestions.md, "What history establishes".
 */

import { areaPlanFromBed } from '@/domain/layout/areaPlan';
import type { PlanArea } from '@/domain/layout/areaPlan';
import type { PlantSnapshot } from '@/domain/layout/cropSnapshot';
import type { RectCm } from '@/domain/layout/geometry';
import { areaCm2, intersect, subtract } from '@/domain/layout/geometry';
import { previewPlan } from '@/domain/layout/planPreview';
import type { PatternRegion } from '@/domain/layout/planPreviewRows';
import { plantedPatternComponents } from '@/domain/layout/rowPattern';
import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import { compareEvents } from '@/domain/records/gardenHistory';
import type { Mutable } from '@/shared/types/mutable';

export type GroundObservation = RectCm & {
  readonly crop: PlantSnapshot;
  readonly since: string;
  readonly lastDate: string;
  readonly endedAt?: string;
  readonly eventId: string;
  readonly order: number;
};

type GroundCrop = { crop: PlantSnapshot; bounds: RectCm };

export function areaPlants(area: PlanArea): PlantSnapshot[] {
  if (area.kind === 'rows') {
    if (area.occupiedPlantPositions?.length === 0) return [];
    return plantedPatternComponents(area.pattern, area.occupiedPlantPositions)
      .map((entry) => entry.crop)
      .filter((plant) => plant.id);
  }
  if (area.kind !== 'broadcast') return [];
  return area.sowing.kind === 'crop' ? [area.sowing.crop] : area.sowing.mixture.components.map((c) => c.crop);
}

/**
 * Identity is crop + physical rectangle, never a bed or area ID. Checkpoints
 * extend observations; they are not sowing events. Absence supplies an upper
 * bound on removal, not a harvest date.
 */
export function groundHistory(events: readonly GardenEventSnapshot[], date: string): GroundObservation[] {
  const result: GroundObservation[] = [];
  let active = new Map<string, Mutable<GroundObservation>>();
  for (const event of [...events].filter((e) => e.status !== 'planned' && e.date <= date).sort(compareEvents)) {
    const next = new Map<string, Mutable<GroundObservation>>();
    for (const { crop: plant, bounds } of eventGround(event)) {
      const key = JSON.stringify([plant.id, plant.cultivarId, plant.familyId, bounds]);
      const observation = active.get(key) ?? {
        ...bounds,
        crop: plant,
        since: event.date,
        lastDate: event.date,
        eventId: event.id,
        order: event.order,
      };
      if (!active.has(key)) result.push(observation);
      Object.assign(observation, { lastDate: event.date, eventId: event.id, order: event.order });
      next.set(key, observation);
    }
    for (const [key, observation] of active) if (!next.has(key)) observation.endedAt = event.date;
    active = next;
  }
  return result;
}

/**
 * Pick the most recently observed crops independently on each portion of ground.
 * Components observed together share precedence and must all remain represented.
 */
export function precedingCrops(
  observations: readonly GroundObservation[],
  target: RectCm,
): { crops: readonly { observation: GroundObservation; overlapCm2: number }[]; unknownAreaCm2: number } {
  const ordered = [...observations].sort((a, b) => b.lastDate.localeCompare(a.lastDate) || b.order - a.order);
  let uncovered = [target];
  const result: { observation: GroundObservation; overlapCm2: number }[] = [];
  for (let i = 0; i < ordered.length;) {
    const first = ordered[i],
      group: GroundObservation[] = [];
    while (i < ordered.length && ordered[i].eventId === first.eventId) group.push(ordered[i++]);
    for (const observation of group) {
      const overlapCm2 = uncovered.reduce((sum, r) => sum + sharedArea(r, observation), 0);
      if (overlapCm2) result.push({ observation, overlapCm2 });
    }
    for (const observation of group) uncovered = uncovered.flatMap((r) => subtract(r, observation));
  }
  return { crops: result, unknownAreaCm2: uncovered.reduce((sum, r) => sum + areaCm2(r), 0) };
}

// The ground two rectangles share, in cm².
function sharedArea(a: RectCm, b: RectCm): number {
  const shared = intersect(a, b);
  return shared ? areaCm2(shared) : 0;
}

// Every crop the event's garden holds, with its ground in garden coordinates.
function eventGround(event: GardenEventSnapshot): GroundCrop[] {
  return event.document.beds.flatMap((bed) => {
    const plan = areaPlanFromBed(bed);
    // Only the rows are laid out, so a problem elsewhere in the plan does not hide its crops.
    const { areas } = previewPlan(plan, bed);
    return plan.areas.flatMap((area) => areaGround(bed, area, areas.get(area.id)?.regions ?? []));
  });
}

// A row area's crops stand on its drawn regions; any other area's crops share the whole area.
function areaGround(bed: Pick<RectCm, 'xCm' | 'yCm'>, area: PlanArea, regions: readonly PatternRegion[]): GroundCrop[] {
  if (area.kind !== 'rows') {
    const bounds = { xCm: bed.xCm + area.xCm, yCm: bed.yCm + area.yCm, widthCm: area.widthCm, lengthCm: area.lengthCm };
    return areaPlants(area).map((crop) => ({ crop, bounds }));
  }
  return regions.map((region) => ({
    crop: region.crop,
    bounds: {
      xCm: bed.xCm + region.xCm,
      yCm: bed.yCm + region.yCm,
      widthCm: region.widthCm,
      lengthCm: region.lengthCm,
    },
  }));
}
