/*
 * Records an activity of a plan draft as done, from the record dialog. A recorded activity
 * changes what the review suggests, so the review is asked again and each row keeps its
 * suggestion when the new review still has one for the same place. A sowing batch keeps its seed
 * plan, as it does while seedbed links change.
 */

import { activitySuggestions } from '@/domain/activities/activitySuggestions';
import { activityKey, matchesActivityScope } from '@/domain/activities/draftActivityPlan';
import type { PlannerRow } from '@/domain/activities/plannerRows';
import { dayKey } from '@/domain/records/gardenHistory';
import type { GardenEventDetails } from '@/domain/records/gardenHistory';
import type { SeedbedActual } from '@/domain/seedbed/recordedSeedbed';
import {
  completePlan,
  recordDraftActivity,
  reviewDraftActivities,
} from '@/features/actual-state/api/activityRepository';
import type { Plan, ReviewContext } from '@/features/planning/types/planDraftTypes';
import { storageError } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';

import type { CalendarRows } from './useCalendarRows';

export type ActivityRecording = {
  /**
   * Asks the review again after an activity was recorded, and matches its proposals with those of
   * `previous`, the context the recording left (the current one when none is given). A failure asks
   * for a refresh by hand.
   */
  refreshAfterRecording: (previous?: ReviewContext) => Promise<void>;
  /** Records the activity of the record dialog. A failure is thrown for the dialog to show. */
  completeActivity: (
    details: GardenEventDetails,
    actual?: readonly SeedbedActual[],
    actualProductAmount?: number,
  ) => Promise<void>;
};

/** Records activities as done, and follows the review. */
export function useRecording(plan: Plan, calendar: CalendarRows): ActivityRecording {
  const { t } = useI18n();
  const { source, review, context, garden, activityFocus, isSaving, setSaving, setPending, setError } = plan;
  const { setContext, setRows, setInitialRows, setReviewRefreshNeeded, newRow, missingPositionRows } = plan;

  async function refreshAfterRecording(previous: ReviewContext = context) {
    try {
      const nextReview = await reviewDraftActivities(source, dayKey());
      const next = { ...previous, review: nextReview, proposals: activitySuggestions(garden, nextReview) };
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
      const reviewedRows = (current: readonly PlannerRow[]) =>
        current.flatMap((row) => {
          if (!row.suggestion) return [row];
          const suggestion = reviewedProposals.get(activityKey(row.suggestion));
          if (!suggestion) return [];
          return row.sowingBatchId
            ? [{ ...row, suggestion }]
            : [{ ...row, suggestion, seedbedPlan: suggestion.seedbedPlan }];
        });
      const matched = new Set(reviewedProposals.values());
      const added = next.proposals
        .filter((proposal) => !matched.has(proposal))
        .map((proposal) => newRow(proposal, { automatic: true }, next));
      // Use the same generated rows in the baseline and in the editable list.
      setContext(next);
      if (activityFocus)
        plan.setOverviewDefaults(
          (current) =>
            new Map(
              [...reviewedRows([...current.values()]), ...added].map(
                (row) => [activityKey(row.suggestion!), row] as const,
              ),
            ),
        );
      const merge = (current: readonly PlannerRow[]) => {
        const rows = activityFocus ? reviewedRows(current) : [...reviewedRows(current), ...added];
        return [...rows, ...missingPositionRows(rows, next)];
      };
      setRows(merge);
      setInitialRows(merge);
      setReviewRefreshNeeded(false);
    } catch {
      setReviewRefreshNeeded(true);
      setError(t('timeline.activityReviewRefreshFailed'));
    }
  }

  async function completeActivity(
    details: GardenEventDetails,
    actual?: readonly SeedbedActual[],
    actualProductAmount?: number,
  ) {
    const { recording } = plan;
    if (!recording || isSaving() || plan.needsDraftSave) return;
    const { row, task } = recording;
    if (row) {
      const problem = calendar.invalidActivity({ ...row, plannedDate: details.date }, new Set(), { record: true });
      if (problem) throw storageError(problem);
    }
    const payload = row && calendar.rowPayload(row);
    const key = JSON.stringify([
      'record-activity',
      source.version,
      review.baseId,
      review.baseVersion,
      task.id,
      task.version,
      payload,
      details,
      actual,
      actualProductAmount,
    ]);
    setSaving(true);
    setPending(true);
    setError('');
    try {
      const completedTask = await plan.request(key, (id) =>
        payload
          ? recordDraftActivity({ source, today: dayKey(), review }, { row: payload, details, actual }, id)
          : completePlan(task, details, id, { actual, actualProductAmount }),
      );
      const adopted = calendar.adoptTasks(row ? [row] : [], [completedTask], { close: false });
      plan.setRecording(undefined);
      await refreshAfterRecording(adopted);
    } finally {
      setSaving(false);
      setPending(false);
    }
  }

  return { refreshAfterRecording, completeActivity };
}
