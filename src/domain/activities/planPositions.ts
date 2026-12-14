// Which positions each transplant row of the plan can take. Rows of one crop in one area
// share that area's positions: one that is planted, reserved by a scheduled transplant or
// taken by another row is not offered again. A row without a batch of its own takes every
// free position when it is the first such row of its crop and has a date, and none otherwise.

import type { GardenDocument } from '@/domain/gardens/gardenDocument';

import { positionReservations } from './draftActivityPlan';
import type { ActivityReview } from './draftActivityPlan';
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
