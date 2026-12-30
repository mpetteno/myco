/*
 * The stand-in for activityDeletionRepository in the UI tests: a planned or cancelled activity leaves the
 * fixture's `activities` after the `deleteSave` gate. As delete_garden_activity does, it answers for one already
 * gone, and refuses one that changed or is done (40001) and a sowing whose cut is still planned (P4516).
 */

import type * as Real from '@/features/records/api/activityDeletionRepository';
import { activityTexts } from '@/features/records/api/activityErrors';
import { errorCodes } from '@/shared/supabase/errorCodes';

import { wordedBy } from './failures';
import { fixture, passGate, refusal, standsInFor } from './fixture';

// A failure as the real repository throws it.
const activityFailure = wordedBy(activityTexts);

export const deleteActivity: typeof Real.deleteActivity = async (current) => {
  const data = fixture();
  await passGate(data.deleteSave, activityFailure);
  const activity = data.activities?.find((value) => value.id === current.id);
  if (!activity) return;
  if (activity.status === 'completed' || activity.version !== current.version)
    throw activityFailure(refusal(errorCodes.rowChanged));
  if (data.activities?.some((cut) => cut.status === 'planned' && cut.greenManureCut?.sowingId === activity.id))
    throw activityFailure(refusal(errorCodes.greenManureCutLinked));
  data.activities = data.activities?.filter((value) => value.id !== activity.id);
};

standsInFor<typeof Real>({ deleteActivity });
