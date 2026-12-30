/*
 * The crops a line of the plan puts in the ground, and where they stand once it is done, for the
 * care they ask for: the card of a planting says that care (PlantingCare.tsx), and its line and
 * its bed's say how much of it is to do. See docs/activities.md, "Care after planting".
 */

import type { ActivityProposal } from '@/domain/activities/activityProposals';
import type { PlanGroup } from '@/domain/activities/planCards';
import { cropsPutInGround } from '@/domain/activities/plantingHole';
import type { CarePlace } from '@/domain/calendar/careDue';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { CropIdentity } from '@/domain/layout/cropSnapshot';
import { sameData } from '@/shared/types/sameData';

/** The crops `activity` puts in the ground; of a transplant card's, the one with `cropKey` alone. */
export function plantingCrops(activity: ActivityProposal, garden: GardenDocument, cropKey?: string): CropIdentity[] {
  return cropsPutInGround(activity, garden).filter((crop) => !cropKey || cropSelectionKey(crop) === cropKey);
}

/**
 * Where the crops a line of the plan planted stand: its bed, its area and their crop choices.
 * Nothing until a planting of the line is done, and for work that plants no crop.
 */
export function plantedPlace(group: PlanGroup, garden: GardenDocument): CarePlace | undefined {
  const done = donePlanting(group);
  const { bedId, areaId } = done?.activity ?? {};
  if (!done || !bedId) return undefined;
  const cropKeys = plantingCrops(done.activity, garden, done.cropKey).map(cropSelectionKey);
  return cropKeys.length ? { bedId, areaId, cropKeys } : undefined;
}

/**
 * Whether no place before the one at `index` is that place with those crops. Two lines can have
 * planted one place, a sowing done again for one: both say its care, which is still one care.
 */
export function firstOfPlace(places: readonly (CarePlace | undefined)[], index: number): boolean {
  return places.findIndex((place) => sameData(place, places[index])) === index;
}

// The planting of a line that is done: a card's, with the crop the card is of, once one of its transplants is.
function donePlanting(group: PlanGroup): { activity: ActivityProposal; cropKey?: string } | undefined {
  if (group.kind === 'sowing-card') return undefined;
  if (group.kind !== 'transplant-card') return group.kind === 'completed' ? { activity: group.activity } : undefined;
  const batch = group.items
    .flatMap((item) => (item.kind === 'completed' ? [item.activity.transplantBatch] : []))
    .find(Boolean);
  return batch && { activity: group.proposal, cropKey: batch.cropKey };
}
