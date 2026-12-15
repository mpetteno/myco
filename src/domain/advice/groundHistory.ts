/*
 * What grew where: the crops of the recorded gardens as rectangles of ground, in cm from the
 * garden's corner, with the days each one is seen. Ground is followed by position, never by bed
 * or area id, so history holds when a bed is moved, split or replaced. Surfaces are in cm².
 * See docs/suggestions.md, "What history establishes".
 */

import { areaPlanFromBed } from '@/domain/layout/areaPlan';
import type { PlanArea } from '@/domain/layout/areaPlan';
import type { BedBounds } from '@/domain/layout/bed';
import type { PatternRegion } from '@/domain/layout/patternGeometry';
import { previewPlanting } from '@/domain/layout/plantingGeometry';
import type { PlantSnapshot } from '@/domain/layout/plantingPlan';
import { plantedPatternComponents } from '@/domain/layout/rowPattern';
import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import { compareEvents } from '@/domain/records/gardenHistory';
import type { Mutable } from '@/shared/types/mutable';

export type GroundObservation = BedBounds & {
  readonly plant: PlantSnapshot;
  readonly since: string;
  readonly lastDate: string;
  readonly endedAt?: string;
  readonly eventId: string;
  readonly order: number;
};

type GroundCrop = { plant: PlantSnapshot; bounds: BedBounds };

export function areaPlants(area: PlanArea): PlantSnapshot[] {
  if (area.kind === 'rows') {
    if (area.occupiedPlantPositions?.length === 0) return [];
    return plantedPatternComponents(area.pattern, area.pendingTransplantCropKeys, area.occupiedPlantPositions)
      .map((entry) => entry.plant)
      .filter((plant) => plant.id);
  }
  if (area.kind !== 'broadcast') return [];
  return area.sowing.kind === 'crop' ? [area.sowing.plant] : area.sowing.mixture.components.map((c) => c.plant);
}

export function intersection(a: BedBounds, b: BedBounds): BedBounds | null {
  const xCm = Math.max(a.xCm, b.xCm),
    yCm = Math.max(a.yCm, b.yCm);
  const widthCm = Math.min(a.xCm + a.widthCm, b.xCm + b.widthCm) - xCm;
  const lengthCm = Math.min(a.yCm + a.lengthCm, b.yCm + b.lengthCm) - yCm;
  return widthCm > 0 && lengthCm > 0 ? { xCm, yCm, widthCm, lengthCm } : null;
}

export function subtract(a: BedBounds, b: BedBounds): BedBounds[] {
  const hit = intersection(a, b);
  if (!hit) return [a];
  return [
    { ...a, lengthCm: hit.yCm - a.yCm },
    { ...a, yCm: hit.yCm + hit.lengthCm, lengthCm: a.yCm + a.lengthCm - hit.yCm - hit.lengthCm },
    { xCm: a.xCm, yCm: hit.yCm, widthCm: hit.xCm - a.xCm, lengthCm: hit.lengthCm },
    {
      xCm: hit.xCm + hit.widthCm,
      yCm: hit.yCm,
      widthCm: a.xCm + a.widthCm - hit.xCm - hit.widthCm,
      lengthCm: hit.lengthCm,
    },
  ].filter((r) => r.widthCm > 0 && r.lengthCm > 0);
}

export const groundArea = (bounds: BedBounds): number => bounds.widthCm * bounds.lengthCm;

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
    for (const { plant, bounds } of eventGround(event)) {
      const key = JSON.stringify([plant.id, plant.cultivarId, plant.familyId, bounds]);
      const observation = active.get(key) ?? {
        ...bounds,
        plant,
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
  target: BedBounds,
): { crops: readonly { observation: GroundObservation; overlap: number }[]; unknownArea: number } {
  const ordered = [...observations].sort((a, b) => b.lastDate.localeCompare(a.lastDate) || b.order - a.order);
  let uncovered = [target];
  const result: { observation: GroundObservation; overlap: number }[] = [];
  for (let i = 0; i < ordered.length;) {
    const first = ordered[i],
      group: GroundObservation[] = [];
    while (i < ordered.length && ordered[i].eventId === first.eventId) group.push(ordered[i++]);
    for (const observation of group) {
      const overlap = uncovered.reduce(
        (sum, r) => sum + (intersection(r, observation) ? groundArea(intersection(r, observation)!) : 0),
        0,
      );
      if (overlap) result.push({ observation, overlap });
    }
    for (const observation of group) uncovered = uncovered.flatMap((r) => subtract(r, observation));
  }
  return { crops: result, unknownArea: uncovered.reduce((sum, r) => sum + groundArea(r), 0) };
}

// Every crop the event's garden holds, with its ground in garden coordinates.
function eventGround(event: GardenEventSnapshot): GroundCrop[] {
  return event.document.beds.flatMap((bed) => {
    const plan = areaPlanFromBed(bed);
    // Only the rows are laid out, so a problem elsewhere in the plan does not hide its crops.
    const regions = previewPlanting(plan, bed).patterns?.regions ?? [];
    return plan.areas.flatMap((area) => areaGround(bed, area, regions));
  });
}

// A row area's crops stand on their drawn regions; any other area's crops share the whole area.
function areaGround(
  bed: Pick<BedBounds, 'xCm' | 'yCm'>,
  area: PlanArea,
  regions: readonly PatternRegion[],
): GroundCrop[] {
  if (area.kind !== 'rows') {
    const bounds = { xCm: bed.xCm + area.xCm, yCm: bed.yCm + area.yCm, widthCm: area.widthCm, lengthCm: area.lengthCm };
    return areaPlants(area).map((plant) => ({ plant, bounds }));
  }
  return regions
    .filter((region) => region.areaId === area.id)
    .map((region) => ({
      plant: region.plant,
      bounds: {
        xCm: bed.xCm + region.xCm,
        yCm: bed.yCm + region.yCm,
        widthCm: region.widthCm,
        lengthCm: region.lengthCm,
      },
    }));
}
