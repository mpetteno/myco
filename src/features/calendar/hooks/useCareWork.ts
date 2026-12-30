/*
 * The saves of the care dialog: one care activity for each bed, added or recorded as done, sent
 * one after the other through the save of the screen the dialog is drawn in (workSaveScope.ts).
 * Each is a change of its own, named by what it sends, so sending it again writes nothing twice,
 * and each one saved shows at once in the garden's work. The first that fails stops the rest,
 * and the dialog sends what is left again.
 * See docs/activities.md, "Care after planting".
 */

import { useRef } from 'react';

import type { Activity } from '@/domain/activities/activities';
import type { CareStep } from '@/features/calendar/types/careDue';
import { addActivity, completeActivity } from '@/features/records/api/activityRepository';
import { useSaveWork } from '@/features/records/hooks/workSaveScope';
import type { DataError } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';

/** The saves of the care dialog. */
export type CareWork = {
  readonly pending: boolean;
  /** Why the last step sent was not saved. */
  readonly failure: DataError | undefined;
  /** Sends the steps in order, stopping at the first that fails; answers how many were saved. */
  readonly send: (steps: readonly CareStep[]) => Promise<number>;
};

/** The saves of the care of the garden `gardenId`. */
export function useCareWork(gardenId: string): CareWork {
  const saveWork = useSaveWork();
  // How many steps of the run were saved: read once the run has ended.
  const saved = useRef(0);
  // The dialog's own pending and failure; the screen's save sends each step.
  const saving = useSave<readonly CareStep[], void>({
    name: 'careWork',
    save: async (steps) => {
      for (const step of steps) {
        await saveWork({ gardenId, key: stepKey(step), send: ([requestId]) => sendStep(step, requestId) });
        saved.current += 1;
      }
    },
  });
  return {
    pending: saving.pending,
    failure: saving.failure,
    send: async (steps) => {
      saved.current = 0;
      await saving.run(steps);
      return saved.current;
    },
  };
}

// What names a step among the saves: the same step sent again is the same request.
function stepKey(step: CareStep): string {
  if ('add' in step) return JSON.stringify(['care', 'add', step.add, step.done]);
  const { complete, date, notes } = step;
  return JSON.stringify(['care', 'complete', complete.id, complete.version, date, notes]);
}

async function sendStep(step: CareStep, requestId: string): Promise<Activity> {
  if ('add' in step) return addActivity({ details: step.add, done: step.done }, requestId);
  const { complete, date, notes } = step;
  const { activity } = await completeActivity(complete, { date, title: complete.title, notes }, requestId);
  return activity;
}
