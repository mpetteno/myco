/*
 * Records an activity of a plan draft as done, from the record dialog. A recorded activity
 * changes what the review suggests, so the review is asked again and each row keeps its
 * proposal when the new review still has one for the same place. A sowing batch keeps its seed
 * plan, as it does while seedbed links change.
 */

import { activityKey, matchesActivityScope } from '@/domain/activities/activityProposals';
import { draftProposals } from '@/domain/activities/draftProposals';
import type { RecordDetails } from '@/domain/records/records';
import type { SeedbedActual } from '@/domain/seedbed/recordedSeedbed';
import type { DraftPlanState, ReviewedDraftPlan } from '@/features/planning/types/draftPlan';
import {
  completeActivity,
  recordDraftActivity,
  reviewDraftActivities,
} from '@/features/records/api/activityRepository';
import { dataError, toDataError } from '@/shared/errors/dataError';

import type { CalendarRows } from './useActivityAdoption';

export type ActivityRecording = {
  /**
   * Asks the review again after an activity was recorded, as a read, and matches its proposals with
   * those of `previous`, the reviewed draft the recording left (the current one when none is given). A
   * failure asks for a refresh by hand.
   */
  refreshAfterRecording: (previous?: ReviewedDraftPlan) => Promise<void>;
  /**
   * Records the activity of the record dialog, then reads the review again. A failure of the record
   * is thrown for the dialog to show.
   */
  completeActivity: (details: RecordDetails, actual?: readonly SeedbedActual[]) => Promise<void>;
};

/** Records activities as done, and follows the review. */
export function useRecording(plan: DraftPlanState, calendar: CalendarRows): ActivityRecording {
  const { source, review, reviewed, garden, edit, newRow, missingPositionRows } = plan;

  function refreshAfterRecording(previous: ReviewedDraftPlan = reviewed) {
    return plan.read(() => readReview(previous));
  }

  async function readReview(previous: ReviewedDraftPlan) {
    try {
      const nextReview = await reviewDraftActivities(source);
      const next = { ...previous, review: nextReview, proposals: draftProposals(garden, nextReview) };
      const nextByKey = new Map(next.proposals.map((proposal) => [activityKey(proposal), proposal]));
      const reviewedProposals = new Map(
        previous.proposals.flatMap((earlier) => {
          const key = activityKey(earlier);
          const exact = nextByKey.get(key);
          if (exact) return [[key, exact] as const];
          const sameScope = next.proposals.filter((proposal) => matchesActivityScope(proposal, earlier));
          return sameScope.length === 1 ? [[key, sameScope[0]] as const] : [];
        }),
      );
      const matched = new Set(reviewedProposals.values());
      const added = next.proposals
        .filter((proposal) => !matched.has(proposal))
        .map((proposal) => newRow(proposal, { automatic: true }, next));
      // The same generated rows go to the baseline and to the editable list.
      edit({
        type: 'reviewRead',
        reviewed: next,
        replacements: reviewedProposals,
        added,
        positions: missingPositionRows([], next),
      });
    } catch (problem) {
      const failure = toDataError(problem);
      edit({ type: 'reviewReadFailed' });
      // Against a draft or garden changed since, no retry succeeds: the plan has to be reloaded.
      plan.fail(failure.kind === 'conflict' ? failure : dataError('planning.activityRefreshFailed'));
    }
  }

  async function submitCompletion(details: RecordDetails, actual?: readonly SeedbedActual[]) {
    const { recording } = plan;
    if (!recording || plan.needsDraftSave) return;
    const { row, activity } = recording;
    if (row) {
      const problem = calendar.rowProblemKey({ ...row, plannedDate: details.date }, new Set(), {
        recordingDone: true,
      });
      if (problem) throw dataError(problem);
    }
    const payload = row && calendar.rowPayload(row);
    const key = JSON.stringify([
      'record-activity',
      source.version,
      review.baseId,
      review.baseVersion,
      activity.id,
      activity.version,
      payload,
      details,
      actual,
    ]);
    const recorded = plan.attempt(async () => {
      const { activity: completedActivity } = await plan.request(key, (id) =>
        payload
          ? recordDraftActivity({ source, review }, { row: payload, details, actual }, id)
          : completeActivity(activity, details, id, { actual }),
      );
      edit({ type: 'recordingClosed' });
      return await calendar.adoptActivities(row ? [row] : [], [completedActivity], { close: false });
    });
    const adopted = await recorded.catch((problem: unknown) => {
      // The dialog says why; the plan behind it offers to reload when it is out of date.
      if (toDataError(problem).kind === 'conflict') plan.fail(problem);
      throw problem;
    });
    // The record is saved: what follows is a read, which leaves nothing to save.
    if (adopted) await refreshAfterRecording(adopted);
  }

  return { refreshAfterRecording, completeActivity: submitCompletion };
}
