import { areaPlanFromBed } from '../area-editor/areaPlan';
import type { GardenDocument } from '../gardens/gardenDocument';
import { plantSelectionKey } from '../planting/plantingPlan';
import { remainingInSeedbed } from '../seedbed/recordedSeedbed';
import type { SeedbedEvent } from '../seedbed/recordedSeedbed';
import type { ReferenceData } from '../catalogue-reference/referenceModel';
import { areaPlants } from '../suggestions/groundHistory';
import { recommendActivityTiming } from '../suggestions/activityTiming';
import type { PlantingActivity, ReadinessConstraint, TimingPlant } from '../suggestions/activityTiming';
import type { ActivityReview, Suggestion } from './draftActivityPlan';

export function plantingActivity(row: Suggestion): PlantingActivity | undefined {
  if (row.type === 'seedbed_sowing' || row.type === 'transplant') return row.type;
  if (row.type === 'planting' && !row.changes?.some(change => change.facet === 'crop' && change.after === null)) return 'direct_sowing';
}

export function activityPlants(garden: GardenDocument, row: Suggestion): TimingPlant[] {
  if (row.type === 'seedbed_sowing' || row.type === 'transplant') return row.seedbedPlan?.map(line => line.plant) ?? [];
  if (row.type !== 'planting') return [];
  return garden.beds.filter(bed => !row.bedId || row.bedId === bed.id).flatMap(bed => {
    try {
      return areaPlanFromBed(bed).areas.filter(area => !row.areaId || row.areaId === area.id).flatMap(areaPlants);
    } catch { return []; }
  });
}

export function draftActivityTiming(garden: GardenDocument, row: Suggestion, references: ReferenceData | null, from: string,
  readiness?: ReadinessConstraint, allowedMonths?: readonly number[]) {
  const activity = plantingActivity(row);
  return activity ? recommendActivityTiming(references, garden.location, activityPlants(garden, row), activity, from, readiness, allowedMonths) : undefined;
}

export function needsGroundPreparation(review: ActivityReview, row: Suggestion) {
  if (row.type !== 'planting' && row.type !== 'transplant') return false;
  return [...review.proposals, ...review.related.filter(activity => activity.status === 'planned')]
    .some(activity => activity.type === 'layout' && activity.changes?.some(change => change.facet === 'garden'
      || (change.bed === row.bedId && (!change.area || !row.areaId || change.area === row.areaId))));
}

export function seedbedShortages(row: Suggestion, events: SeedbedEvent[] | undefined, today: string) {
  if (row.type !== 'transplant' || !events || !row.seedbedPlan?.length) return [];
  const balance = new Map(remainingInSeedbed(events, today).map(entry => [entry.key, entry.count]));
  const needed = new Map<string, { plant: TimingPlant; needed: number }>();
  for (const { plant, planned } of row.seedbedPlan) {
    const key = plantSelectionKey(plant);
    const previous = needed.get(key);
    needed.set(key, { plant, needed: planned + (previous?.needed ?? 0) });
  }
  return [...needed].flatMap(([key, crop]) => {
    const available = balance.get(key) ?? 0;
    return available < crop.needed ? [{ ...crop, available }] : [];
  });
}
