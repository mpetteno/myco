/*
 * The orders work is listed and done in. The plan lists a bed's work by kind, the plants first, and
 * within a kind by area, so that the list follows the bed; what clears mulch or plants leads the
 * preparation. Work recorded together is done the other way round: what leaves with its area, the
 * ground, then what goes in it, or the database refuses a planting in an area that is not there yet.
 * See docs/activities.md, "Record several activities together".
 */

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { areaKey } from '@/domain/layout/areaPlan';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';

import type { ActivityType } from './activities';
import { draftActivityBed, dressesGround, preparesGround, scopeAreas, sharedAreas } from './activityProposals';
import type { ActivityProposal } from './activityProposals';
import { mulchLayer } from './mulchLayers';

/** The draft's garden and the garden it starts from, whose beds and areas give the order of the list. */
export type PlanDocuments = { readonly garden: GardenDocument; readonly base: GardenDocument };

const activityPhase: Record<ActivityType, number> = {
  planting: 0,
  transplant: 0,
  seedbed_sowing: 1,
  layout: 2,
  composter: 2,
  seedbed_loss: 3,
  seedbed_discard: 3,
  mulch: 4,
  care: 5,
  harvest: 6,
  other: 7,
};

// The order the work of one day is done in: the ground, what leaves it, the plants, then their care.
const workPhase: Record<ActivityType, number> = {
  layout: 0,
  composter: 0,
  seedbed_sowing: 3,
  planting: 3,
  transplant: 3,
  seedbed_loss: 4,
  seedbed_discard: 4,
  mulch: 4,
  care: 5,
  harvest: 6,
  other: 7,
};

// Before the ground: what an area that goes still holds, so that another can take its place.
const LEAVING_PHASE = -1;

// Between the ground and the plants: what stood there goes, then the ground is fed.
const CLEARING_PHASE = 1;

// Among the preparation of a bed: the mulch comes off, the plants come out, then the rest.
const LAST_CLEARING = 2;

const DRESSING_PHASE = 2;

export function orderSeedbedBeforeTransplants<T>(
  items: readonly T[],
  activityFor: (item: T) => Pick<ActivityProposal, 'type' | 'seedbedLines'>,
): T[] {
  const sowingByCrop = new Map<string, T[]>();
  for (const item of items) {
    const activity = activityFor(item);
    if (activity.type !== 'seedbed_sowing') continue;
    for (const { crop } of activity.seedbedLines ?? []) {
      const key = cropSelectionKey(crop);
      const sowing = sowingByCrop.get(key) ?? [];
      sowing.push(item);
      sowingByCrop.set(key, sowing);
    }
  }
  const ordered = new Set<T>();
  for (const item of items) {
    const activity = activityFor(item);
    if (activity.type === 'transplant')
      for (const sowing of (activity.seedbedLines ?? []).flatMap(
        ({ crop }) => sowingByCrop.get(cropSelectionKey(crop)) ?? [],
      ))
        ordered.add(sowing);
    ordered.add(item);
  }
  return [...ordered];
}

export function orderDraftActivities<T>(items: readonly T[], activityFor: (item: T) => ActivityProposal): T[] {
  return [...items].sort((a, b) => listPhase(activityFor(a)) - listPhase(activityFor(b)));
}

/**
 * Work as the plan lists it: the whole garden's, the seedbed's, then each bed's in the garden's order,
 * and in a bed by kind and by area, several areas by the first and their layers from the ground up. Work of a whole bed comes before that of its areas.
 */
export function orderPlanActivities<T>(
  items: readonly T[],
  activityFor: (item: T) => ActivityProposal,
  { garden, base }: PlanDocuments,
): T[] {
  const beds = [...garden.beds, ...base.beds];
  const bedOrder = new Map(
    [...new Set(['', null, ...beds.map((bed) => bed.id)])].map((id, index) => [id, index] as const),
  );
  // The draft's own areas last, so that they win over the areas the bed had before.
  const areaOrder = new Map(
    [...base.beds, ...garden.beds].flatMap((bed) =>
      scopeAreas(bed).map((areaId, index) => [areaKey({ bedId: bed.id, areaId }), index + 1] as const),
    ),
  );
  const placed = items.map((item) => {
    const activity = activityFor(item);
    const areas = activity.areaId ? [activity.areaId] : sharedAreas(activity);
    const places = areas.map((areaId) => areaOrder.get(areaKey({ bedId: activity.bedId, areaId })) ?? 0);
    const first = places.length ? Math.min(...places) : 0;
    return {
      item,
      rank: [
        bedOrder.get(draftActivityBed(activity)) ?? bedOrder.size,
        listPhase(activity),
        clearingOrder(activity),
        first,
        layerOf(activity),
      ],
    };
  });
  return placed.sort((a, b) => compareRanks(a.rank, b.rank)).map(({ item }) => item);
}

/** Work recorded together, in the order it is done. */
export function orderWorkDone<T>(items: readonly T[], activityFor: (item: T) => ActivityProposal): T[] {
  const rank = (item: T) => [donePhase(activityFor(item)), layerOf(activityFor(item))];
  return [...items].sort((a, b) => compareRanks(rank(a), rank(b)));
}

/** Whether a planting only takes a crop away. */
export function clearsCrop({ type, changes }: ActivityProposal): boolean {
  return type === 'planting' && !!changes?.some((change) => change.facet === 'crop' && change.after === null);
}

/** Whether a planting only takes out of an area that keeps its crop the plants a draft names. */
export function removesPlants({ type, changes }: Pick<ActivityProposal, 'type' | 'changes'>): boolean {
  return type === 'planting' && !!changes?.some((change) => change.facet === 'plant-removal');
}

/** The positions of the plants a planting takes out of areas that keep their crop, area after area; none for other work. */
export const removedPositions = ({ changes = [] }: Pick<ActivityProposal, 'changes'>): readonly string[] =>
  changes.flatMap((change) => (change.facet === 'plant-removal' ? (change.positions ?? []) : []));

/** Whether a planting puts nothing in the ground: it clears its area, or takes plants out of it. */
export const takesPlantsOut = (activity: ActivityProposal): boolean => clearsCrop(activity) || removesPlants(activity);

/** Whether a mulch only takes mulch away, from every area it names. */
export function clearsMulch({ type, changes }: ActivityProposal): boolean {
  const mulches = (changes ?? []).filter((change) => change.facet === 'mulch');
  return type === 'mulch' && mulches.length > 0 && mulches.every(({ after }) => Array.isArray(after) && !after.length);
}

/** Whether work clears what an area the draft no longer has still holds: its plants, or its mulch. */
export const clearsLeavingArea = (activity: ActivityProposal): boolean =>
  (takesPlantsOut(activity) || clearsMulch(activity)) && !!activity.changes?.some(({ leaves }) => leaves);

const layerOf = (activity: ActivityProposal): number => mulchLayer(activity)?.number ?? 0;

function clearingOrder(activity: ActivityProposal): number {
  if (clearsMulch(activity)) return 0;
  return takesPlantsOut(activity) ? 1 : LAST_CLEARING;
}

function donePhase(activity: ActivityProposal): number {
  if (clearsLeavingArea(activity)) return LEAVING_PHASE;
  if (takesPlantsOut(activity) || clearsMulch(activity)) return CLEARING_PHASE;
  return dressesGround(activity) ? DRESSING_PHASE : workPhase[activity.type];
}

// Clearing plants or mulch and feeding the ground are listed with the layout work.
function listPhase(activity: ActivityProposal): number {
  const prepares = takesPlantsOut(activity) || clearsMulch(activity) || preparesGround(activity);
  return activityPhase[prepares ? 'layout' : activity.type];
}

function compareRanks(a: readonly number[], b: readonly number[]): number {
  for (const [index, value] of a.entries()) if (value !== b[index]) return value - b[index];
  return 0;
}
