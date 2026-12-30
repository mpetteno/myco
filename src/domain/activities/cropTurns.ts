/*
 * The turns of one crop of an area planted a part at a time: which of them are scheduled or done,
 * and which plants are left for the others. Nothing says it but the draft and its transplants. Each
 * transplant, by its day, takes the turn it holds most plants of, and the plants left are shared
 * out again among the turns left. A place stays free after its harvest: the draft follows the
 * garden and leaves it empty, so no turn takes it. See docs/activities.md, "Staggered planting".
 */

import { areaKey } from '@/domain/layout/areaPlan';
import type { AreaScope } from '@/domain/layout/areaPlan';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { PatternPoint } from '@/domain/layout/planPreviewRows';
import { plantsByTurn } from '@/domain/layout/succession';

import type { ActivityReview, RelatedActivity } from './activityProposals';
import { sownCrop } from './cropSowing';
import { plantedPositions, transplantArea } from './transplantPositions';
import type { TransplantArea } from './transplantPositions';

/** The turns of a crop in an area. */
export type CropTurns = {
  /** How many there are: those asked for, fewer when there are fewer plants. */
  readonly of: number;
  /** The scheduled and done transplants, by their day. */
  readonly transplants: readonly RelatedActivity[];
  /** The turn of each of them, by its id; one past the turns asked for has none. */
  readonly taken: ReadonlyMap<string, number>;
  /** The numbers of the turns still to plan, first to last. */
  readonly left: readonly number[];
};

/** The turns of a crop, or nothing in an area planted at once. */
export function cropTurns(
  { area, points }: TransplantArea,
  cropKey: string,
  review: ActivityReview,
  scope: AreaScope,
): CropTurns | undefined {
  if (!area.succession) return undefined;
  let plants = points.filter((point) => cropSelectionKey(point.crop) === cropKey);
  const of = Math.min(area.succession.turns, plants.length);
  let left = Array.from({ length: of }, (_, index) => index + 1);
  const transplants = areaPlantings(review, scope)
    .filter((activity) => activity.transplantBatch?.cropKey === cropKey)
    .sort((a, b) => transplantDay(a).localeCompare(transplantDay(b)));
  const taken = new Map<string, number>();
  for (const activity of transplants) {
    const positions = new Set(positionsOf(activity));
    const holds = (point: PatternPoint) => positions.has(point.positionId);
    const held = plantsByTurn(plants, area, left.length).map((turn) => turn.filter(holds).length);
    const most = Math.max(0, ...held);
    const number = most ? left[held.indexOf(most)] : undefined;
    if (number) taken.set(activity.id, number);
    left = left.filter((turn) => turn !== number);
    plants = plants.filter((point) => !holds(point));
  }
  return { of, transplants, taken, left };
}

/** The positions of an area that have their plant: those standing in the garden as recorded. */
export const usedPositions = (layout: TransplantArea, review: ActivityReview, scope: AreaScope): readonly string[] =>
  plantedPositions(layout, transplantArea(review.base, scope));

/** The day a transplant was done, or is on the calendar for. */
export const transplantDay = ({ completedDate, date }: Pick<RelatedActivity, 'completedDate' | 'date'>): string =>
  completedDate ?? date;

const positionsOf = ({ completedTransplantPositions, transplantBatch, changes }: RelatedActivity): readonly string[] =>
  completedTransplantPositions ?? transplantBatch?.positions ?? changes?.[0]?.positions ?? [];

// The transplants of the draft into an area and the sowings of one of its crops, whatever its version was when they were scheduled.
const areaPlantings = (review: ActivityReview, scope: AreaScope): RelatedActivity[] =>
  review.related.filter(
    (activity) =>
      (activity.type === 'transplant' || !!sownCrop(activity)) &&
      activity.status !== 'cancelled' &&
      areaKey(activity) === areaKey(scope),
  );
