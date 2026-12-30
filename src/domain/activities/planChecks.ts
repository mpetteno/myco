/*
 * What stands between a row of the plan and the calendar: the form in which it is sent,
 * the reason it cannot be scheduled or recorded yet, and whether the plan has changes
 * that are not saved. A reason is a translation key; the planner shows it on the row.
 */

import { isSeedbedActivityType, validActual } from '@/domain/seedbed/recordedSeedbed';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { sameData } from '@/shared/types/sameData';
import { parseDay } from '@/shared/units/days';

import { validateActivity } from './activities';
import type { Activity } from './activities';
import { removesPlants } from './activityOrder';
import { sharedAreas } from './activityProposals';
import type { RelatedActivity, ActivityToSchedule } from './activityProposals';
import { proposalComposter } from './composterWork';
import { sownCrop } from './cropSowing';
import { positionCropKey, savedRow } from './draftActivities';
import type { DraftActivity } from './draftActivities';
import type { DressingPlan } from './dressingPlan';
import { mulchLayer } from './mulchLayers';
import type { PositionPlan } from './planPositions';
import type { TransplantBatch } from './transplantPositions';

// What stops the materials of a row: they are not known yet, or a dressing has none to spread.
const dressingStops = ['unknown', 'nothing'] as const;

type DressingStop = (typeof dressingStops)[number];

type RowCheck = {
  readonly gardenId: string;
  /** Seed quantities of a sowing with destinations cannot be trusted before the reference data has loaded. */
  readonly referencesLoaded: boolean;
  readonly positionPlan: PositionPlan | undefined;
  /** What stops the materials of the row: they are not known yet, or a dressing has none to spread. */
  readonly dressing?: DressingStop;
  /** The rows scheduled or recorded together with this one. */
  readonly batchIds: ReadonlySet<string>;
  readonly relatedById: ReadonlyMap<string, RelatedActivity>;
  /** The day of the sowing a cut follows, empty when unknown. */
  readonly sowingDate: (id?: string) => string;
  /** The row is being recorded as done, not scheduled. */
  readonly recordingDone?: boolean;
};

const dressingProblems = {
  unknown: 'amendment.waitForAdvice',
  nothing: 'amendment.chooseMaterial',
} as const satisfies Record<DressingStop, TranslationKey>;

/**
 * A row as the calendar takes it, with the materials its dressing spreads. `batchIds` are the rows sent
 * with it: a cut sent with its sowing names no sowing yet.
 */
export function activityToSchedule(
  row: DraftActivity,
  positionPlan: PositionPlan | undefined,
  dressing: DressingPlan | undefined,
  batchIds: ReadonlySet<string> = new Set(),
): ActivityToSchedule {
  const {
    id: _id,
    proposal,
    transplantCropKey: _crop,
    greenManureDraft,
    cutParentId,
    amendments: _edits,
    removedWork: _removed,
    ...own
  } = row;
  const details = dressing?.lines.length ? { ...own, amendments: dressing.lines } : own;
  const composterId = proposal && proposalComposter(proposal);
  if (composterId) return { ...details, composterId };
  const layer = proposal && mulchLayer(proposal);
  const areaIds = proposal ? sharedAreas(proposal) : [];
  if (layer || areaIds.length) {
    // Of plantings, only the plants that go are taken from several areas at once.
    const plantRemoval = proposal?.type === 'planting' && { plantRemoval: true as const };
    return {
      ...details,
      ...(areaIds.length && { areaIds }),
      ...(layer && { mulchLayer: layer.number }),
      ...plantRemoval,
    };
  }
  const sownCropKey = proposal && sownCrop(proposal);
  if (sownCropKey) return { ...details, sownCropKey };
  if (proposal && removesPlants(proposal)) return { ...details, plantRemoval: true };
  if (positionPlan) {
    return { ...details, transplantBatch: positionPlan.batch };
  }
  if (greenManureDraft) return { ...details, greenManureSowing: true };
  if (cutParentId && batchIds.has(cutParentId) && details.greenManureCut) {
    return { ...details, greenManureCut: { ...details.greenManureCut, sowingId: undefined } };
  }
  return details;
}

/** The first reason a row cannot be scheduled or recorded, as the key of its message. Nothing when it can. */
export function rowProblem(row: DraftActivity, check: RowCheck): TranslationKey | undefined {
  const early = sowingProblem(row, check.referencesLoaded) ?? positionProblem(row, check.positionPlan);
  if (early) return early;
  if (check.dressing) return dressingProblems[check.dressing];
  if (
    validateActivity({ ...row, gardenId: check.gardenId }) ||
    (isSeedbedActivityType(row.activityType) && !row.seedbedLines?.length) ||
    (row.activityType === 'transplant' && !row.proposal && !row.transplantCropKey) ||
    (row.greenManureCut?.nextCropDate && !parseDay(row.greenManureCut.nextCropDate))
  ) {
    return 'planning.invalidDetails';
  }
  return cutProblem(row, check);
}

/** True when a row is new or differs, in what is saved of it, from the row of the same id in `initial`. */
export function rowsEdited(rows: readonly DraftActivity[], initial: readonly DraftActivity[]): boolean {
  const baseline = new Map(initial.map((row) => [row.id, row]));
  return rows.some((row) => {
    const previous = baseline.get(row.id);
    return !previous || (row !== previous && !sameData(savedRow(row), savedRow(previous)));
  });
}

/**
 * True when an edit of a scheduled transplant changed its set of positions (their order does not
 * count) or how many plants come from the seedbed.
 */
export function transplantEditsPending(
  edits: readonly { readonly activity: Activity; readonly batch: TransplantBatch }[],
): boolean {
  return edits.some(
    ({ activity, batch }) =>
      !samePositions(activity.transplantBatch?.positions, batch.positions) ||
      (!!activity.transplantBatch && activity.transplantBatch.seedbedCount !== batch.seedbedCount),
  );
}

function samePositions(saved: readonly string[] | undefined, edited: readonly string[]): boolean {
  if (!saved || saved.length !== edited.length) return false;
  const kept = new Set(saved);
  return edited.every((position) => kept.has(position));
}

function sowingProblem(row: DraftActivity, referencesLoaded: boolean): TranslationKey | undefined {
  if (row.activityType !== 'seedbed_sowing') return;
  if (!referencesLoaded && !row.sowingBatchId && row.seedbedLines?.some((line) => line.sources.length))
    return 'seedbed.loadingSurvival';
  return row.seedbedLines?.some((line) => !validActual(line.planned)) ? 'seedbed.checkQuantities' : undefined;
}

function positionProblem(row: DraftActivity, positionPlan: PositionPlan | undefined): TranslationKey | undefined {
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
    return 'activity.invalidTransplantPositions';
  return undefined;
}

// Why a green manure cut cannot go ahead: its sowing is not scheduled with it, not done yet, or dated after it.
function cutProblem(row: DraftActivity, check: RowCheck): TranslationKey | undefined {
  const cut = row.greenManureCut;
  if (!cut) return;
  const { batchIds, relatedById, sowingDate, recordingDone: record = false } = check;
  if (row.cutParentId && !batchIds.has(row.cutParentId)) {
    return record ? 'greenManure.waitForSowing' : 'greenManure.scheduleSowingFirst';
  }
  if (record && relatedById.get(cut.sowingId ?? '')?.status !== 'completed') return 'greenManure.waitForSowing';
  return sowingDate(cut.sowingId) > row.plannedDate ? 'greenManure.cutDateOrder' : undefined;
}
