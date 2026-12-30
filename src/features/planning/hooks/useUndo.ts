/*
 * Undoes a completed activity of a plan draft, once the person has confirmed: its work leaves the
 * recorded garden, and the review, read again, proposes it anew. The activity is read before the
 * question, which names it, its day and what goes with it.
 */

import { useState } from 'react';

import type { Activity } from '@/domain/activities/activities';
import type { RelatedActivity } from '@/domain/activities/activityProposals';
import { withAreaNumbers } from '@/domain/activities/areaMark';
import { loadOwnCompletedActivity } from '@/features/planning/api/plannedActivityRepository';
import type { DraftPlanState } from '@/features/planning/types/draftPlan';
import { undoActivity } from '@/features/records/api/completedActivityRepository';
import { workPhotosKey } from '@/features/records/api/queries';
import { toDataError } from '@/shared/errors/dataError';
import { watchScreen } from '@/shared/ui/screenInFront';

import type { ActivityRecording } from './useRecording';

export type Undo = {
  /** The completed activity the person is asked about, while they are. */
  readonly undoing: Activity | undefined;
  /** Asks whether to undo a completed activity. */
  readonly askUndo: (completed: RelatedActivity) => Promise<void>;
  readonly closeUndo: () => void;
  /** Undoes the activity asked about. A failure is thrown for the dialog to show. */
  readonly undo: () => Promise<void>;
};

/** Undoes completed activities, and follows the review. */
export function useUndo(plan: DraftPlanState, refreshAfterRecording: ActivityRecording['refreshAfterRecording']): Undo {
  const { source, garden } = plan;
  const [undoing, setUndoing] = useState<Activity>();

  async function askUndo(completed: RelatedActivity) {
    if (plan.unplanDisabled || plan.needsDraftSave) return;
    plan.clearFailure();
    const inFront = watchScreen();
    await plan.read(async () => {
      const activity = await loadOwnCompletedActivity(completed.id, { gardenId: garden.id, draftId: source.draftId });
      if (inFront()) setUndoing({ ...activity, title: completed.title, areaNumbers: completed.areaNumbers });
    });
  }

  async function undo() {
    if (!undoing) return;
    // The photos of the work go with it.
    const undone = await plan
      .attempt(async () => {
        await plan.request(JSON.stringify(['undo', undoing.id, undoing.version]), (id) => undoActivity(undoing, id));
        return true;
      }, [workPhotosKey(undoing.gardenId)])
      .catch((problem: unknown) => {
        // The dialog says why; the plan behind it offers to reload when it is out of date.
        if (toDataError(problem).kind === 'conflict') plan.fail(problem);
        throw problem;
      });
    if (!undone) return;
    setUndoing(undefined);
    plan.onUndone();
    const activity = withAreaNumbers(undoing.title, undoing.areaNumbers);
    await refreshAfterRecording(undefined, { key: 'planning.activityUndone', values: { activity } });
  }

  return { undoing, askUndo, closeUndo: () => setUndoing(undefined), undo };
}
