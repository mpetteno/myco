/*
 * How a row of a plan draft goes to the calendar and comes back from it: the activity a row
 * sends, the problem that stops it, and what the plan keeps once the calendar holds an activity.
 * A scheduled row leaves the plan; a green manure cut planned with its sowing stays, now
 * linked to the scheduled sowing.
 */

import type { Activity } from '@/domain/activities/activities';
import { activityKey } from '@/domain/activities/activityProposals';
import type { ActivityToSchedule } from '@/domain/activities/activityProposals';
import {
  draftRowKey,
  relatedActivity,
  reservationForActivity,
  savedRow,
  isPositionProposal,
} from '@/domain/activities/draftActivities';
import type { DraftActivity } from '@/domain/activities/draftActivities';
import { draftProposals } from '@/domain/activities/draftProposals';
import { rowProblem, activityToSchedule } from '@/domain/activities/planChecks';
import type { DraftPlanState, ReviewedDraftPlan } from '@/features/planning/types/draftPlan';
import { dataError } from '@/shared/errors/dataError';
import type { TranslationKey } from '@/shared/i18n/i18n';

export type CalendarRows = {
  rowPayload: (row: DraftActivity, batchIds?: ReadonlySet<string>) => ActivityToSchedule;
  /** The translation key of what stops the row from being scheduled, or recorded with `recordingDone`. */
  rowProblemKey: (
    row: DraftActivity,
    batchIds: ReadonlySet<string>,
    options?: { recordingDone?: boolean },
  ) => TranslationKey | undefined;
  /** Marks the row, says why it stopped the plan, and opens the row on its first invalid field. */
  reportRowProblem: (row: DraftActivity, problem: TranslationKey) => void;
  /** Takes the activities the calendar saved for `selected` into the review, drops their rows, and returns the new context. */
  adoptActivities: (
    selected: readonly DraftActivity[],
    activities: readonly Activity[],
    options: { close: boolean },
  ) => Promise<ReviewedDraftPlan>;
};

/** Checks and sends rows to the calendar, and adopts what it saved. */
export function useActivityAdoption(plan: DraftPlanState): CalendarRows {
  const { source, garden, savedRows, projectedRows, positionPlans, edit, fail, focusAfterUpdate } = plan;

  function rowPayload(row: DraftActivity, batchIds?: ReadonlySet<string>) {
    return activityToSchedule(row, positionPlans.get(row.id), batchIds);
  }

  function rowProblemKey(
    row: DraftActivity,
    batchIds: ReadonlySet<string>,
    { recordingDone = false }: { recordingDone?: boolean } = {},
  ) {
    return rowProblem(row, {
      gardenId: garden.id,
      referencesLoaded: !plan.reference.loading,
      positionPlan: positionPlans.get(row.id),
      batchIds,
      relatedById: plan.relatedById,
      sowingDate: plan.sowingDateForCut,
      recordingDone,
    });
  }

  function reportRowProblem(row: DraftActivity, problem: TranslationKey) {
    edit({ type: 'rowRefused', id: row.id });
    fail(dataError(problem));
    const invalid = document.getElementById(row.id)?.querySelector(':invalid');
    const details = invalid?.closest('details');
    if (details) details.open = true;
    plan.openPlannerActivity(row.id);
  }

  async function adoptActivities(
    selected: readonly DraftActivity[],
    activities: readonly Activity[],
    { close }: { close: boolean },
  ): Promise<ReviewedDraftPlan> {
    const { next, committed, promotedCuts, replaced } = adoption(plan, selected, activities);
    const remaining = [...projectedRows.filter((row) => !committed.has(row.id)), ...promotedCuts];
    const extraPositions = plan.missingPositionRows(remaining, next);
    const baseline = [...savedRows.filter((row) => !committed.has(row.id)), ...promotedCuts, ...extraPositions];
    const kept = plan.stored.rows.filter((row) => !replaced.has(draftRowKey(row)));
    let failure: unknown;
    // The saved list changes only when a scheduled row or a promoted cut is in it.
    if (kept.length < plan.stored.rows.length || promotedCuts.length)
      await plan.storeRows(source, [...kept, ...promotedCuts.map(savedRow)]).catch((problem: unknown) => {
        failure = problem;
      });
    const stored = failure === undefined;
    const [activity] = activities;
    const told = !close && activities.length === 1;
    edit({
      type: 'activitiesAdopted',
      reviewed: next,
      rows: [...remaining, ...extraPositions],
      // A cut whose rows could not be saved is not saved, so it does not count as such.
      baseline: stored ? baseline : baseline.filter((row) => !promotedCuts.some((cut) => cut.id === row.id)),
      notice: told
        ? {
            key: activity.status === 'completed' ? 'timeline.activityRecorded' : 'timeline.activityScheduleSaved',
            activity: activity.title,
          }
        : undefined,
    });
    if (told) focusAfterUpdate(activity.id);
    if (!stored) fail(failure);
    plan.onSaved(activities, close && stored);
    return next;
  }

  return { rowPayload, rowProblemKey, reportRowProblem, adoptActivities };
}

// What the calendar's activities change in the plan: the review holds them, their rows leave, and a
// green manure cut planned with a scheduled sowing now points at the sowing's activity.
function adoption(plan: DraftPlanState, selected: readonly DraftActivity[], activities: readonly Activity[]) {
  const { review, reviewed, garden, visibleRows } = plan;
  const committed = new Map(selected.map((row, index) => [row.id, activities[index]]));
  const updated = activities.map(relatedActivity);
  const updatedIds = new Set(updated.map((activity) => activity.id));
  const nextReview = {
    ...review,
    related: [...review.related.filter((row) => !updatedIds.has(row.id)), ...updated],
    transplantReservations: [
      ...review.transplantReservations.filter((row) => !updatedIds.has(row.id)),
      ...activities
        .filter((activity) => activity.activityType === 'transplant' && activity.status === 'planned')
        .map(reservationForActivity),
    ],
  };
  const promotedCuts = visibleRows.flatMap((row) => {
    const parent = row.cutParentId ? committed.get(row.cutParentId) : undefined;
    if (!parent || !row.greenManureCut || committed.has(row.id)) return [];
    return [{ ...row, cutParentId: undefined, greenManureCut: { ...row.greenManureCut, sowingId: parent.id } }];
  });
  const replaced = new Set(selected.map((row) => draftRowKey(savedRow(row))));
  const next: ReviewedDraftPlan = {
    ...reviewed,
    review: nextReview,
    proposals: draftProposals(garden, nextReview).filter(
      (proposal) => isPositionProposal(proposal) || !replaced.has(`activity:${activityKey(proposal)}`),
    ),
  };
  return { next, committed, promotedCuts, replaced };
}
