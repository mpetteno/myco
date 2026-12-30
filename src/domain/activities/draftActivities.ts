/*
 * The rows of the plan screen before they are scheduled: a proposal the gardener has
 * touched, or an activity added by hand. A row keeps the proposal it answers, so it is
 * found again when the draft changes. What is saved of a row with the draft leaves the
 * proposal out, because the next review supplies it again, and names it by its activity key.
 * See docs/activities.md, "Schedule a draft".
 */

import { areaKey } from '@/domain/layout/areaPlan';
import type { AreaScope } from '@/domain/layout/areaPlan';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { isSeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedLine, SeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import { seedbedLinkKey } from '@/domain/seedbed/seedbed';
import { isObject } from '@/shared/types/isObject';
import { isOneOf } from '@/shared/types/isOneOf';

import { activityTypes } from './activities';
import type { Activity } from './activities';
import { activityKey, scopeAreas, scopedSeedbed } from './activityProposals';
import type { ActivityReview, RelatedActivity, ActivityToSchedule, ActivityProposal } from './activityProposals';
import type { WorkItem } from './activityWork';
import type { AmendmentEdits } from './amendments';
import { sownCrop } from './cropSowing';
import type { DraftSource } from './drafts';
import type { GreenManureDraft } from './greenManurePlan';
import { transplantBatchLines } from './transplantPositions';
import type { TransplantBatch } from './transplantPositions';

/** A row of the plan that is not scheduled yet. One added by hand has no `proposal`. */
export type DraftActivity = Omit<ActivityToSchedule, 'amendments'> & {
  readonly id: string;
  /** What was chosen or changed in the materials to spread; the advice gives the rest. */
  readonly amendments?: AmendmentEdits;
  /** The names of the lines written from the plan that were taken away (`workItems.ts`). */
  readonly removedWork?: readonly string[];
  /** The crop of a transplant row, which a mixed area needs before the row has positions. */
  readonly transplantCropKey?: string;
  readonly proposal?: ActivityProposal;
  readonly greenManureDraft?: GreenManureDraft;
  readonly cutParentId?: string;
};

/** What is saved of a row with the draft. `sowingLines` holds the seedbed lines of a sowing batch only. */
export type SavedDraftActivity = Omit<ActivityToSchedule, 'seedbedLines' | 'greenManureSowing' | 'amendments'> & {
  readonly id: string;
  readonly amendments?: AmendmentEdits;
  readonly removedWork?: readonly string[];
  readonly transplantCropKey?: string;
  readonly activityKey?: string;
  readonly greenManureDraft?: GreenManureDraft;
  readonly sowingLines?: readonly SeedbedLine[];
};

// How far an activity of the plan is: on the calendar, done, or cancelled.
const committedStatuses = ['scheduled', 'completed', 'cancelled'] as const;

/** How far an activity of the plan is: on the calendar, done, or cancelled. */
export type CommittedStatus = (typeof committedStatuses)[number];

/** One line of the plan: a row still being drafted, or an activity that is scheduled, done or cancelled. */
export type PlanItem =
  | { readonly id: string; readonly row: DraftActivity; readonly kind: 'draft' }
  | { readonly id: string; readonly activity: RelatedActivity; readonly kind: CommittedStatus };

// Where a line of the plan stands: a row still to schedule, or as far as its activity is.
const planItemStatuses = ['remaining', ...committedStatuses] as const;

export type PlanItemStatus = (typeof planItemStatuses)[number];

/** Where one crop of a sowing goes, with the key of the seedbed link it supplies. */
export type SowingDestination = {
  readonly crop: SeedbedLine['crop'];
  readonly source: SeedbedLine['sources'][number];
  readonly key: string;
};

/**
 * Whether a stored value is a draft's plan rows: each with its id, its type, its bed, its day or
 * none, its title and notes. The database checks every field of a row when it is saved
 * (`private.valid_draft_activities`); these are the ones every row has.
 */
export function validSavedDraftActivities(value: unknown): value is readonly SavedDraftActivity[] {
  return (
    Array.isArray(value) &&
    value.every(
      (row) =>
        isObject(row) &&
        typeof row.id === 'string' &&
        isOneOf(activityTypes, row.activityType) &&
        typeof row.bedId === 'string' &&
        typeof row.plannedDate === 'string' &&
        typeof row.title === 'string' &&
        typeof row.notes === 'string',
    )
  );
}

export function rowProposal(row: DraftActivity): ActivityProposal {
  return (
    row.proposal ?? {
      type: row.activityType,
      bedId: row.bedId,
      areaId: row.areaId,
      seedbedLines: row.seedbedLines,
      transplantCropKey: row.transplantCropKey,
      transplantBatch: row.transplantBatch,
      sowingBatchId: row.sowingBatchId,
    }
  );
}

export function isPositionProposal(proposal: ActivityProposal): boolean {
  return !!proposal.changes?.some((change) => change.facet === 'transplant-positions');
}

/**
 * The crop a transplant's positions are planned for: the row's own, else that of its only seedbed
 * line. A batch chosen for the row is checked against it (`planChecks.ts`), so the batch does not
 * come first here.
 */
export function positionCropKey(row: Pick<DraftActivity, 'transplantCropKey' | 'seedbedLines'>): string | undefined {
  return row.transplantCropKey ?? onlyLineCrop(row.seedbedLines);
}

export function positionCropScopeKey(
  row: AreaScope & Pick<DraftActivity, 'transplantCropKey' | 'seedbedLines'>,
): string {
  return JSON.stringify([areaKey(row), positionCropKey(row)]);
}

/** Whether an activity on the calendar holds positions of its area: a transplant, or the sowing of one of its crops. */
export const reservesPositions = ({ activityType, activityChanges }: Activity): boolean =>
  activityType === 'transplant' || !!sownCrop({ changes: activityChanges });

export function reservationForActivity(activity: Activity): ActivityReview['transplantReservations'][number] {
  const { id, bedId, areaId, activityChanges: changes } = activity;
  return { id, bedId, areaId, changes };
}

/** The seedbed lines of a transplant batch, each asking for `count` plants: by default those the batch takes from the seedbed. */
export function transplantSupplyLines(
  lines: readonly SeedbedLine[] | undefined,
  batch: TransplantBatch,
  count = batch.seedbedCount,
): SeedbedLine[] | undefined {
  return transplantBatchLines(lines, batch)?.map((line) => ({
    ...line,
    planned: count,
    sources: line.sources.map((source) => ({ ...source, count })),
  }));
}

export function itemProposal(item: PlanItem): ActivityProposal {
  return item.kind === 'draft' ? rowProposal(item.row) : item.activity;
}

/** What an item is drawn from: its draft row, or the activity on the calendar. */
export function itemDetails(item: PlanItem): DraftActivity | RelatedActivity {
  return item.kind === 'draft' ? item.row : item.activity;
}

export function itemStatus(item: PlanItem): PlanItemStatus {
  return item.kind === 'draft' ? 'remaining' : item.kind;
}

export function committedGroupStatus(items: readonly Pick<PlanItem, 'kind'>[]): CommittedStatus {
  if (items.some((item) => item.kind === 'scheduled')) return 'scheduled';
  if (items.some((item) => item.kind === 'completed')) return 'completed';
  // Transplant drafts without available positions already count as planned.
  return items.some((item) => item.kind === 'draft') ? 'scheduled' : 'cancelled';
}

/** A planned activity as the review lists it, so an activity just saved joins the review without a new read. */
export function relatedActivity(activity: Activity): RelatedActivity {
  return {
    id: activity.id,
    title: activity.title,
    areaNumbers: activity.areaNumbers,
    type: activity.activityType,
    bedId: activity.bedId,
    bedName: activity.bedName,
    areaId: activity.areaId,
    status: activity.status,
    date: activity.plannedDate,
    completedDate: activity.completedDate,
    sourceVersion: activity.plannedSourceVersion ?? 0,
    changes: activity.activityChanges,
    seedbedLines: activity.seedbedLines,
    greenManureCut: activity.greenManureCut,
    transplantCropKey: activity.transplantBatch?.cropKey,
    transplantBatch: activity.transplantBatch,
    completedTransplantPositions: activity.completedTransplantPositions,
    completedTransplantSeedbedCount: activity.completedTransplantSeedbedCount,
    sowingBatchId: activity.sowingBatchId,
    amendments: activity.amendments,
    completedAmendments: activity.completedAmendments,
  };
}

/** The crop of a seedbed sowing of one crop. Sowings of the same crop are shown together. */
export function sowingCrop(proposal: ActivityProposal): string | undefined {
  return proposal.type === 'seedbed_sowing' ? onlyLineCrop(proposal.seedbedLines) : undefined;
}

/** The crop that puts a sowing beside the transplant it supplies in the plan: a transplant's batch first, as the batch is what it plants. */
export function companionCrop(activity: ActivityProposal): string | undefined {
  if (activity.type === 'seedbed_sowing') return sowingCrop(activity);
  if (activity.type !== 'transplant') return;
  return activity.transplantBatch?.cropKey ?? positionCropKey(activity);
}

/** The id of the row of the cut a green manure sowing has planned. */
export const cutRowId = (sowing: Pick<DraftActivity, 'id'>): string => `${sowing.id}-cut`;

/** The draft a green manure sowing keeps of its cut, planted with `profile`. */
export function greenManureDraftFromCut(cut: DraftActivity, profile: GreenManureDraft['profile']): GreenManureDraft {
  return {
    profile,
    cutDate: cut.plannedDate,
    nextCropDate: cut.greenManureCut?.nextCropDate,
    cutDetails: { title: cut.title, notes: cut.notes, workRecap: cut.workRecap, workItems: cut.workItems },
  };
}

/** The crops the seedbed sowings among `rows` sow. */
export function manualSowingCrops(rows: readonly DraftActivity[]): Set<string> {
  return new Set(
    rows
      .filter((row) => row.activityType === 'seedbed_sowing')
      .flatMap((row) => (row.seedbedLines ?? []).map((line) => cropSelectionKey(line.crop))),
  );
}

export function sowingDestinations(lines: readonly SeedbedLine[]): SowingDestination[] {
  return lines.flatMap(({ crop, sources }) =>
    sources.map((source) => ({
      crop,
      source,
      key: seedbedLinkKey({ ...source, cropKey: cropSelectionKey(crop) }),
    })),
  );
}

export function savedRow({ proposal, seedbedLines: _seedbed, ...row }: DraftActivity): SavedDraftActivity {
  return {
    ...row,
    ...(row.sowingBatchId ? { sowingLines: _seedbed } : {}),
    ...(proposal ? { activityKey: activityKey(proposal) } : {}),
  };
}

/**
 * A saved row as the draft's list in the database keeps it: each field named, so what only the screen uses
 * stays behind, and no empty checklist item.
 */
export function storedRow(row: SavedDraftActivity): SavedDraftActivity {
  const manure = row.greenManureDraft;
  const cut = manure?.cutDetails;
  return {
    id: row.id,
    activityType: row.activityType,
    activityKey: row.activityKey,
    bedId: row.bedId,
    areaId: row.areaId,
    plannedDate: row.plannedDate,
    title: row.title,
    notes: row.notes,
    workRecap: row.workRecap,
    workItems: filledItems(row.workItems),
    removedWork: row.removedWork,
    greenManureDraft: manure && {
      profile: manure.profile,
      cutDate: manure.cutDate,
      nextCropDate: manure.nextCropDate,
      cutDetails: cut && {
        title: cut.title,
        notes: cut.notes,
        workRecap: cut.workRecap,
        workItems: filledItems(cut.workItems),
      },
    },
    greenManureCut: row.greenManureCut,
    transplantCropKey: row.transplantCropKey,
    transplantBatch: row.transplantBatch,
    sowingBatchId: row.sowingBatchId,
    sowingLines: row.sowingLines,
    amendments: row.amendments,
  };
}

/** Names a saved row: by its proposal when it has one, so the row of the same proposal replaces it. */
export function draftRowKey(row: SavedDraftActivity): string {
  return row.activityKey ? `activity:${row.activityKey}` : `manual:${row.id}`;
}

/**
 * The saved rows that can still be edited: none that is scheduled, no transplant left without positions unless it
 * answers a proposal (it then loses its date), and no cut that its sowing row already carries.
 */
export function editableSavedRows(saved: readonly SavedDraftActivity[], review: ActivityReview): SavedDraftActivity[] {
  const scheduled = new Set(review.related.filter((row) => row.status === 'planned').map((row) => row.id));
  const editable = saved.flatMap((row) => {
    if (scheduled.has(row.id)) return [];
    if (row.transplantBatch?.positions.length === 0)
      return row.activityKey ? [{ ...row, transplantBatch: undefined, plannedDate: '' }] : [];
    return [row];
  });
  const pairedSowings = new Set(editable.filter((row) => row.greenManureDraft?.cutDetails).map((row) => row.id));
  return editable.filter((row) => !row.greenManureCut?.sowingId || !pairedSowings.has(row.greenManureCut.sowingId));
}

/** The saved rows added by hand, as rows of `nextSource`: one whose bed or area is gone is dropped. */
export function manualDraftActivities(saved: readonly SavedDraftActivity[], nextSource: DraftSource): DraftActivity[] {
  return saved.flatMap((row): DraftActivity[] => {
    if (row.activityKey) return [];
    if (
      row.bedId &&
      !nextSource.garden.beds.some(
        (bed) => bed.id === row.bedId && (!row.areaId || scopeAreas(bed).includes(row.areaId)),
      )
    )
      return [];
    const { activityKey: _key, sowingLines, ...details } = row;
    if (row.sowingBatchId && sowingLines) return [{ ...details, seedbedLines: sowingLines }];
    if (row.activityType === 'transplant' && !row.transplantCropKey) {
      const lines = scopedSeedbed(nextSource.garden, 'transplant', row);
      if (lines.length)
        return lines.map((line, index) => {
          const [destination] = line.sources;
          const transplantCropKey = cropSelectionKey(line.crop);
          return {
            ...details,
            id: index === 0 ? row.id : `${row.id}-${index}`,
            bedId: destination.bedId,
            areaId: destination.areaId,
            transplantCropKey,
            seedbedLines: [line],
          };
        });
    }
    return [
      {
        ...details,
        ...(isSeedbedActivityType(row.activityType)
          ? { seedbedLines: scopedRowSeedbed(nextSource.garden, row.activityType, row) }
          : {}),
      },
    ];
  });
}

export function scopedRowSeedbed(
  garden: DraftSource['garden'],
  type: SeedbedActivityType,
  row: Pick<DraftActivity, 'bedId' | 'areaId' | 'transplantCropKey'>,
): SeedbedLine[] {
  const lines = scopedSeedbed(garden, type, row);
  return type === 'transplant' && row.transplantCropKey
    ? lines.filter((line) => cropSelectionKey(line.crop) === row.transplantCropKey)
    : lines;
}

/** The saved row of a proposal. */
export function storedProposal(
  cached: readonly SavedDraftActivity[],
  proposal: ActivityProposal,
): SavedDraftActivity | undefined {
  return cached.find((row) => row.activityKey === activityKey(proposal));
}

const filledItems = (items: readonly WorkItem[] | undefined) => items?.filter((item) => item.text.trim());

// The crop of an activity's seedbed lines when there is only one.
const onlyLineCrop = (lines: readonly SeedbedLine[] | undefined): string | undefined =>
  lines?.length === 1 ? cropSelectionKey(lines[0].crop) : undefined;
