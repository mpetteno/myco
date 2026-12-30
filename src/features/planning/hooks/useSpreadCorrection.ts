/*
 * Corrects the materials spread by a completed activity of a plan draft: the record stays, with
 * its day. The activity is read before the form opens, and the review is read again after it, for
 * the card and for what was spread in the last months.
 */

import { useState } from 'react';

import type { Activity } from '@/domain/activities/activities';
import type { RelatedActivity } from '@/domain/activities/activityProposals';
import { loadOwnCompletedActivity } from '@/features/planning/api/plannedActivityRepository';
import type { DraftPlanState } from '@/features/planning/types/draftPlan';
import { watchScreen } from '@/shared/ui/screenInFront';

import type { ActivityRecording } from './useRecording';

export type SpreadCorrection = {
  /** The completed activity whose materials are open, while they are. */
  readonly correcting: Activity | undefined;
  /** Opens the materials spread by a completed activity. */
  readonly correctSpread: (completed: RelatedActivity) => Promise<void>;
  readonly closeCorrection: () => void;
  /** Follows the review once they are saved. */
  readonly corrected: () => void;
};

/** Opens the materials of completed activities, and follows the review. */
export function useSpreadCorrection(
  plan: DraftPlanState,
  refreshAfterRecording: ActivityRecording['refreshAfterRecording'],
): SpreadCorrection {
  const { source, garden } = plan;
  const [correcting, setCorrecting] = useState<Activity>();

  async function correctSpread(completed: RelatedActivity) {
    if (plan.unplanDisabled || plan.needsDraftSave) return;
    plan.clearFailure();
    const inFront = watchScreen();
    await plan.read(async () => {
      const activity = await loadOwnCompletedActivity(completed.id, { gardenId: garden.id, draftId: source.draftId });
      if (inFront()) setCorrecting({ ...activity, title: completed.title, areaNumbers: completed.areaNumbers });
    });
  }

  return {
    correcting,
    correctSpread,
    closeCorrection: () => setCorrecting(undefined),
    corrected: () => void refreshAfterRecording(),
  };
}
