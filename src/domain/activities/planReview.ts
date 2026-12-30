/*
 * What a review says has already happened to a plan, sorted the way the planner lists
 * it: scheduled, done, cancelled, then the rows still in the draft. Work done from the
 * draft is listed whatever version it was recorded from: a draft reopened and changed
 * keeps showing it. What the draft still has to do goes by the version instead.
 */

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { areaNumbers } from '@/domain/layout/areaOrder';

import type { PlanDocuments } from './activityOrder';
import { scopeAreas, sharedAreas, workAreaNumbers } from './activityProposals';
import type { ActivityReview, RelatedActivity } from './activityProposals';
import { withAreaNumbers } from './areaMark';
import type { AreaNumbers } from './areaMark';
import { rowProposal } from './draftActivities';
import type { PlanItem, DraftActivity } from './draftActivities';
import type { DraftSource } from './drafts';

/** The calendar activities of a review, by what became of them. */
export type ReviewedWork = {
  readonly relatedById: ReadonlyMap<string, RelatedActivity>;
  /** On the calendar and not done yet. */
  readonly planned: readonly RelatedActivity[];
  /** Done from this version of the draft, and every seedbed sowing that is done. */
  readonly completed: readonly RelatedActivity[];
  /** All that is done, from any version of the draft. */
  readonly done: readonly RelatedActivity[];
};

/** The lines of a plan in list order, and the cancelled cuts among them that can be planned again. */
export type ListedPlan = {
  /** Cancelled cuts whose sowing is still known and has no other cut in the draft, on the calendar or done. */
  readonly cancelledCuts: ReadonlySet<RelatedActivity>;
  readonly planItems: readonly PlanItem[];
};

/** Sorts the activities of `review` for the draft version the plan is made from. */
export function reviewedWork(review: ActivityReview, sourceVersion: DraftSource['version']): ReviewedWork {
  const relatedById = new Map(review.related.map((row) => [row.id, row]));
  const related = review.related.filter((row) => row.status === 'planned');
  const done = review.related.filter((row) => row.status === 'completed');
  const completed = done.filter((row) => row.sourceVersion === sourceVersion || row.type === 'seedbed_sowing');
  return { relatedById, planned: related, completed, done };
}

/** Lists the plan: reviewed work first, then `rows`. A cancelled activity is listed for this version, or as a cut that can be planned again. */
export function listedPlan(
  review: ActivityReview,
  sourceVersion: DraftSource['version'],
  { relatedById, planned: related, done }: ReviewedWork,
  rows: readonly DraftActivity[],
): ListedPlan {
  const activeCutSowings = new Set([
    ...[...related, ...done].map((row) => row.greenManureCut?.sowingId),
    ...rows.map((row) => row.greenManureCut?.sowingId),
  ]);
  const cancelledCuts = new Set(
    review.related.filter((row) => {
      const sowingId = row.greenManureCut?.sowingId;
      return row.status === 'cancelled' && sowingId && relatedById.has(sowingId) && !activeCutSowings.has(sowingId);
    }),
  );
  const planItems: PlanItem[] = [
    ...related.map((activity) => ({ id: activity.id, activity, kind: 'scheduled' as const })),
    ...done.map((activity) => ({ id: activity.id, activity, kind: 'completed' as const })),
    ...review.related
      .filter((row) => row.status === 'cancelled' && (row.sourceVersion === sourceVersion || cancelledCuts.has(row)))
      .map((activity) => ({ id: activity.id, activity, kind: 'cancelled' as const })),
    ...rows.map((row) => ({ id: row.id, row, kind: 'draft' as const })),
  ];
  return { cancelledCuts, planItems };
}

/**
 * The review with the areas of its activities numbered as `garden` numbers them: a draft's plan
 * shows the work on the calendar with the numbers of the draft, which may have areas the garden
 * does not have yet. Work with an area the draft does not have keeps the numbers it came with.
 */
export function reviewInPlace(review: ActivityReview, garden: GardenDocument): ActivityReview {
  return { ...review, related: review.related.map((activity) => activityInPlace(activity, garden)) };
}

/** The numbers of the areas a row of the plan names, as the draft's drawing has them: what its texts show at their mark. */
export function rowAreaNumbers(row: DraftActivity, { garden, base }: PlanDocuments): AreaNumbers {
  return workAreaNumbers(garden, base, rowProposal(row));
}

/** The title of a line of the plan as it is shown: a row with the numbers of the draft, work on the calendar with its own. */
export function planItemTitle(item: PlanItem, documents: PlanDocuments): string {
  return item.kind === 'draft'
    ? withAreaNumbers(item.row.title, rowAreaNumbers(item.row, documents))
    : withAreaNumbers(item.activity.title, item.activity.areaNumbers);
}

/** The day the sowing with this id was done, is on the calendar for, or is planned for in `rows`. Empty when none is known. */
export function sowingDate(
  id: string | undefined,
  relatedById: ReadonlyMap<string, RelatedActivity>,
  rows: readonly DraftActivity[],
): string {
  const sowing = id ? relatedById.get(id) : undefined;
  return sowing?.completedDate ?? sowing?.date ?? rows.find((row) => row.id === id)?.plannedDate ?? '';
}

function activityInPlace(activity: RelatedActivity, { beds }: GardenDocument): RelatedActivity {
  const ids = activity.areaId ? [activity.areaId] : sharedAreas(activity);
  const bed = beds.find(({ id }) => id === activity.bedId);
  const numbers = bed && areaNumbers(scopeAreas(bed), ids);
  return numbers && numbers !== activity.areaNumbers ? { ...activity, areaNumbers: numbers } : activity;
}
