/*
 * What stands between a row of the plan and the calendar: the form in which it is sent,
 * the reason it cannot be scheduled or recorded yet, and whether the plan has changes
 * that are not saved. A reason is a translation key; the planner shows it on the row.
 */

import { parseDay } from '@/domain/records/gardenHistory';
import { isSeedbedPlanType, validActual } from '@/domain/seedbed/recordedSeedbed';
import type { TranslationKey } from '@/shared/i18n/i18n';

import type { RelatedActivity, ScheduleRow } from './draftActivityPlan';
import type { PlannedTask } from './gardenTimeline';
import { positionCropKey, savedRow } from './plannerRows';
import type { PlannerRow } from './plannerRows';
import type { PositionPlan } from './planPositions';
import { homeGrownCount } from './transplantPositions';
import type { TransplantBatch } from './transplantPositions';
import { validateTask } from './workModel';

type RowCheck = {
  readonly gardenId: string;
  /** Seed quantities of a sowing with destinations cannot be trusted before the reference data has loaded. */
  readonly referencesLoaded: boolean;
  readonly positionPlan: PositionPlan | undefined;
  /** The rows scheduled or recorded together with this one. */
  readonly batchIds: ReadonlySet<string>;
  readonly relatedById: ReadonlyMap<string, RelatedActivity>;
  /** The day of the sowing a cut follows, empty when unknown. */
  readonly sowingDate: (id?: string) => string;
  /** The row is being recorded as done, not scheduled. */
  readonly record?: boolean;
};

/** A row as the calendar takes it. `batchIds` are the rows sent with it: a cut sent with its sowing names no sowing yet. */
export function scheduleRowOf(
  row: PlannerRow,
  positionPlan: PositionPlan | undefined,
  batchIds: ReadonlySet<string> = new Set(),
): ScheduleRow {
  const { id: _id, suggestion: _suggestion, greenManureDraft, cutParentId, ...details } = row;
  if (positionPlan) {
    const batch = positionPlan.batch;
    return {
      ...details,
      transplantCropKey: batch.cropKey,
      transplantBatch: { ...batch, seedbedCount: homeGrownCount(batch) },
    };
  }
  if (greenManureDraft) return { ...details, greenManureSowing: true };
  if (cutParentId && batchIds.has(cutParentId) && details.greenManureCut) {
    return { ...details, greenManureCut: { ...details.greenManureCut, sowingId: undefined } };
  }
  return details;
}

/** The first reason a row cannot be scheduled or recorded, as the key of its message. Nothing when it can. */
export function rowProblem(row: PlannerRow, check: RowCheck): TranslationKey | undefined {
  const early = sowingProblem(row, check.referencesLoaded) ?? positionProblem(row, check.positionPlan);
  if (early) return early;
  if (
    validateTask({ ...row, gardenId: check.gardenId }) ||
    (isSeedbedPlanType(row.activityType) && !row.seedbedPlan?.length) ||
    (row.activityType === 'transplant' && !row.suggestion && !row.transplantCropKey) ||
    (row.greenManureCut?.nextCropDate && !parseDay(row.greenManureCut.nextCropDate))
  ) {
    return 'timeline.activityReviewInvalid';
  }
  return cutProblem(row, check);
}

/** True when a row is new or differs, in what is saved of it, from the row of the same id in `initial`. */
export function rowsEdited(rows: readonly PlannerRow[], initial: readonly PlannerRow[]): boolean {
  const baseline = new Map(initial.map((row) => [row.id, row]));
  return rows.some((row) => {
    const previous = baseline.get(row.id);
    return !previous || (row !== previous && JSON.stringify(savedRow(row)) !== JSON.stringify(savedRow(previous)));
  });
}

/**
 * True when an edit of a scheduled transplant changed its set of positions (their order does not
 * count) or how many plants come from the seedbed.
 */
export function transplantEditsPending(
  edits: readonly { readonly task: PlannedTask; readonly batch: TransplantBatch }[],
): boolean {
  return edits.some(
    ({ task, batch }) =>
      !samePositions(task.transplantBatch?.positions, batch.positions) ||
      (!!task.transplantBatch && homeGrownCount(task.transplantBatch) !== homeGrownCount(batch)),
  );
}

function samePositions(saved: readonly string[] | undefined, edited: readonly string[]): boolean {
  if (!saved || saved.length !== edited.length) return false;
  const kept = new Set(saved);
  return edited.every((position) => kept.has(position));
}

function sowingProblem(row: PlannerRow, referencesLoaded: boolean): TranslationKey | undefined {
  if (row.activityType !== 'seedbed_sowing') return;
  if (!referencesLoaded && !row.sowingBatchId && row.seedbedPlan?.some((line) => line.sources.length))
    return 'seedbed.loadingSurvival';
  if (row.seedbedPlan?.some((line) => !validActual(line.planned))) return 'seedbed.checkQuantities';
}

function positionProblem(row: PlannerRow, positionPlan: PositionPlan | undefined): TranslationKey | undefined {
  if (!positionPlan)
    return row.activityType === 'transplant' && row.areaId && positionCropKey(row)
      ? 'planning.fixTransplantArea'
      : undefined;
  const available = new Set(positionPlan.available);
  if (
    !positionPlan.batch.positions.length ||
    positionPlan.batch.cropKey !== positionCropKey(row) ||
    positionPlan.batch.positions.some((position) => !available.has(position))
  )
    return 'timeline.invalidTransplantPositions';
}

// Why a green manure cut cannot go ahead: its sowing is not scheduled with it, not done yet, or dated after it.
function cutProblem(row: PlannerRow, check: RowCheck): TranslationKey | undefined {
  const cut = row.greenManureCut;
  if (!cut) return;
  const { batchIds, relatedById, sowingDate, record = false } = check;
  if (row.cutParentId && !batchIds.has(row.cutParentId)) {
    return record ? 'greenManure.waitForSowing' : 'greenManure.scheduleSowingFirst';
  }
  if (record && relatedById.get(cut.sowingId ?? '')?.status !== 'completed') return 'greenManure.waitForSowing';
  if (sowingDate(cut.sowingId) > row.plannedDate) return 'greenManure.cutDateOrder';
}
