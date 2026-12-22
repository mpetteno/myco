/*
 * What a review says has already happened to a plan, sorted the way the planner lists
 * it: scheduled, done, cancelled, then the rows still in the draft. Done work is listed
 * when it was recorded from this version of the draft; seedbed sowings and green manure
 * cuts are listed whatever the version, because later rows of the plan depend on them.
 */

import type { ActivityReview, RelatedActivity } from './activityProposals';
import type { PlanItem, DraftActivity } from './draftActivities';
import type { DraftSource } from './drafts';

/** The calendar activities of a review, by what became of them. */
export type ReviewedWork = {
  readonly relatedById: ReadonlyMap<string, RelatedActivity>;
  /** On the calendar and not done yet. */
  readonly planned: readonly RelatedActivity[];
  /** Done from this version of the draft, and every seedbed sowing that is done. */
  readonly completed: readonly RelatedActivity[];
  readonly completedCuts: readonly RelatedActivity[];
  /** `completed`, the cuts that are done, and the done sowing each of them cut. */
  readonly completedWork: ReadonlySet<RelatedActivity>;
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
  const completed = review.related.filter(
    (row) => row.status === 'completed' && (row.sourceVersion === sourceVersion || row.type === 'seedbed_sowing'),
  );
  const completedCuts = review.related.filter((row) => row.status === 'completed' && row.greenManureCut);
  const completedWork = new Set([
    ...completed,
    ...completedCuts.flatMap((cut) => {
      const sowing = cut.greenManureCut && relatedById.get(cut.greenManureCut.sowingId);
      return sowing?.status === 'completed' ? [sowing, cut] : [cut];
    }),
  ]);
  return { relatedById, planned: related, completed, completedCuts, completedWork };
}

/** Lists the plan: reviewed work first, then `rows`. A cancelled activity is listed for this version, or as a cut that can be planned again. */
export function listedPlan(
  review: ActivityReview,
  sourceVersion: DraftSource['version'],
  { relatedById, planned: related, completedCuts, completedWork }: ReviewedWork,
  rows: readonly DraftActivity[],
): ListedPlan {
  const activeCutSowings = new Set([
    ...[...related, ...completedCuts].map((row) => row.greenManureCut?.sowingId),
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
    ...[...completedWork].map((activity) => ({ id: activity.id, activity, kind: 'completed' as const })),
    ...review.related
      .filter((row) => row.status === 'cancelled' && (row.sourceVersion === sourceVersion || cancelledCuts.has(row)))
      .map((activity) => ({ id: activity.id, activity, kind: 'cancelled' as const })),
    ...rows.map((row) => ({ id: row.id, row, kind: 'draft' as const })),
  ];
  return { cancelledCuts, planItems };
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
