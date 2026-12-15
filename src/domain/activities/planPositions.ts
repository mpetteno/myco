/*
 * Which positions each transplant row of the plan can take. Rows of one crop in one area
 * share that area's positions: one that is planted, reserved by a scheduled transplant or
 * taken by another row is not offered again. A row without a batch of its own takes every
 * free position when it is the first such row of its crop and has a date, and none otherwise.
 */

import type { GardenDocument } from '@/domain/gardens/gardenDocument';

import { positionReservations } from './draftActivityPlan';
import type { ActivityReview, RelatedActivity, Scope } from './draftActivityPlan';
import { positionCropKey, positionCropScopeKey, positionScopeKey } from './plannerRows';
import type { PlannerRow } from './plannerRows';
import { defaultTransplantSource, plantedPositions, positionsForCrop, transplantArea } from './transplantPositions';
import type { TransplantArea, TransplantBatch } from './transplantPositions';

/** The batch a transplant row plants, and the positions still free for it. */
export type PositionPlan = { readonly batch: TransplantBatch; readonly available: readonly string[] };

type AreaPositions = {
  readonly layout: TransplantArea;
  readonly reserved: ReturnType<typeof positionReservations>;
  readonly unavailable: ReadonlySet<string>;
};

/** An area's positions as one transplant card sees them, and the counts its summary shows. */
export type CardPositions = {
  readonly planted: readonly string[];
  /** Reserved by scheduled transplants, without the one being edited. */
  readonly scheduled: readonly string[];
  /** Taken by the card's draft days other than the active one. */
  readonly assigned: readonly string[];
  /** Free for the day being edited. None while a reservation without positions holds the area. */
  readonly available: readonly string[];
  readonly counts: { readonly scheduled: number; readonly planted: number; readonly remaining: number };
};

type CardUse = {
  readonly scope: Scope;
  /** The scheduled transplant being edited: its own reservation does not stand in its way. */
  readonly editedTaskId?: string;
  /** The positions of each draft day of the card, by row id. */
  readonly drafts: readonly { readonly id: string; readonly positions: readonly string[] }[];
  readonly activeDraftId?: string;
  /** Positions that unsaved edits of the card's other scheduled transplants have taken. */
  readonly otherEdits: readonly string[];
};

/** The position plan of every transplant row that names an area and a crop, by row id. */
export function transplantPositionPlans(
  rows: readonly PlannerRow[],
  garden: GardenDocument,
  review: ActivityReview,
): Map<string, PositionPlan> {
  const positionRows = rows.filter((row) => row.activityType === 'transplant' && row.areaId && positionCropKey(row));
  const models = areaPositions(positionRows, garden, review);
  const choicesByCrop = new Map<string, PlannerRow[]>();
  for (const row of positionRows) {
    const key = positionCropScopeKey(row);
    const list = choicesByCrop.get(key) ?? [];
    list.push(row);
    choicesByCrop.set(key, list);
  }
  return new Map(
    positionRows.flatMap((row) => {
      const model = models.get(positionScopeKey(row));
      if (!model) return [];
      const cropKey = positionCropKey(row)!;
      const choices = choicesByCrop.get(positionCropScopeKey(row)) ?? [];
      const occupiedByOtherRows = new Set(
        choices.filter((other) => other.id !== row.id).flatMap((other) => other.transplantBatch?.positions ?? []),
      );
      const available = model.reserved.legacy
        ? []
        : positionsForCrop(model.layout.points, cropKey).filter(
            (position) => !model.unavailable.has(position) && !occupiedByOtherRows.has(position),
          );
      const preferred = choices.find((other) => !other.transplantBatch);
      const batch = row.transplantBatch ?? {
        cropKey,
        source: defaultTransplantSource(garden, row, cropKey),
        positions: preferred?.id === row.id && row.plannedDate ? available : [],
      };
      return [[row.id, { batch, available }] as const];
    }),
  );
}

/** The positions of one crop in `layout`, sorted by what holds them. The counts ignore the edit in progress. */
export function transplantCardPositions(
  layout: TransplantArea,
  cropKey: string,
  review: ActivityReview,
  { scope, editedTaskId, drafts, activeDraftId, otherEdits }: CardUse,
): CardPositions {
  const targetPositions = positionsForCrop(layout.points, cropKey);
  const planted = plantedPositions(layout, transplantArea(review.base, scope));
  const reserved = positionReservations(review, scope, editedTaskId);
  const assigned = drafts.flatMap((draft) => (draft.id !== activeDraftId ? draft.positions : []));
  const unavailable = new Set([...planted, ...reserved.positions, ...assigned, ...otherEdits]);
  const available = reserved.legacy ? [] : targetPositions.filter((position) => !unavailable.has(position));
  const targetSet = new Set(targetPositions);
  const allReserved = positionReservations(review, scope).positions;
  const occupied = new Set([...planted, ...allReserved, ...drafts.flatMap((draft) => draft.positions)]);
  return {
    planted,
    scheduled: reserved.positions,
    assigned,
    available,
    counts: {
      scheduled: allReserved.filter((position) => targetSet.has(position)).length,
      planted: planted.filter((position) => targetSet.has(position)).length,
      remaining: targetPositions.filter((position) => !occupied.has(position)).length,
    },
  };
}

/** True when the area has a transplant on the calendar or done, or a draft row that has taken positions in it. */
export function areaHasTransplantWork(
  scope: Scope,
  activities: readonly RelatedActivity[],
  rows: readonly PlannerRow[],
): boolean {
  return (
    activities.some((row) => row.type === 'transplant' && row.bedId === scope.bedId && row.areaId === scope.areaId) ||
    rows.some(
      (row) => row.bedId === scope.bedId && row.areaId === scope.areaId && !!row.transplantBatch?.positions.length,
    )
  );
}

/** The rows that can go on the calendar as they are: a transplant once it has a date and positions, any other row always. */
export function rowsReadyToSchedule(
  rows: readonly PlannerRow[],
  plans: ReadonlyMap<string, PositionPlan>,
): PlannerRow[] {
  return rows.filter((row) => {
    const positionPlan = plans.get(row.id);
    if (!positionPlan) return row.activityType !== 'transplant';
    return !!row.plannedDate && positionPlan.batch.positions.length > 0;
  });
}

function areaPositions(
  rows: readonly PlannerRow[],
  garden: GardenDocument,
  review: ActivityReview,
): Map<string, AreaPositions> {
  const areas = new Map(rows.map((row) => [positionScopeKey(row), row]));
  return new Map(
    [...areas].flatMap(([key, row]) => {
      const layout = transplantArea(garden, row);
      if (!layout) return [];
      const reserved = positionReservations(review, row);
      return [
        [
          key,
          {
            layout,
            reserved,
            unavailable: new Set([
              ...plantedPositions(layout, transplantArea(review.base, row)),
              ...reserved.positions,
            ]),
          },
        ] as const,
      ];
    }),
  );
}
