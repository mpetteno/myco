/*
 * The plan's save as the forms of recorded work drawn in it reach it (the care of a planting,
 * done or put aside, the materials spread, the photos of a day): a request of the plan like any
 * other, through its runner, one at a time, with its request id kept until it succeeds or is
 * refused. The activity a save answers is told to the screen the plan is drawn in, which shows
 * it among the garden's work. The function is the same one for as long as the plan is open.
 */

import { useState } from 'react';

import type { DraftPlanEvents } from '@/features/planning/types/draftPlan';
import type { SaveWork, WorkChange } from '@/features/records/hooks/workSaveScope';
import { dataError } from '@/shared/errors/dataError';
import { useLatest } from '@/shared/hooks/useLatest';

import type { PlanRunner } from './usePlanRunner';

type Plan = Pick<PlanRunner, 'attempt' | 'request'> & { readonly onSaved: DraftPlanEvents['planSaved'] };

/** The save the plan of a draft offers the forms inside it. */
export function usePlanWorkSave(plan: Plan): SaveWork {
  async function save({ key, send, marks }: WorkChange) {
    const ran = await plan.attempt(async () => {
      const activity = await (key === undefined ? send([]) : plan.request(key, (id) => send([id])));
      // A form's save leaves the plan open.
      if (activity) plan.onSaved([activity], { close: false });
      return true;
    }, marks);
    // Another request of the plan is running: the form says so.
    if (!ran) throw dataError('workspace.busy');
  }
  // Called from a form's save, in a later render than the one that handed it over.
  const latest = useLatest(save);
  const [kept] = useState((): SaveWork => (change) => latest.current(change));
  return kept;
}
