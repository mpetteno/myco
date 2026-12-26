/*
 * The stand-in for recordedSeedbedRepository in the UI tests: seedbed events live in the
 * fixture's `seedbedEvents`, and a loss or discard adds a completed activity to `activities` as the
 * database would. `addSeedbedEvent` is shared with the activity stand-in.
 */

import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { activityTexts } from '@/features/records/api/activityErrors';
import type * as Real from '@/features/seedbed/api/recordedSeedbedRepository';
import { errorCodes } from '@/shared/supabase/errorCodes';

import { wordedBy } from './failures';
import { answer, clone, fixture, passGate, refusal, standsInFor } from './fixture';
import type { FixtureActivity } from './fixture';
import { keepWorkPhotos } from './workPhotoRepository';

// A failure as the real repository throws it.
const activityFailure = wordedBy(activityTexts);

/** Adds `event` to the seedbed, after the events already there. */
export function addSeedbedEvent(event: Omit<SeedbedEvent, 'order'> & { gardenId?: string }): void {
  const data = fixture();
  data.seedbedEvents ??= [];
  data.seedbedEvents.push({ ...event, changes: [...event.changes], order: data.seedbedEvents.length + 1 });
}

export const loadRecordedSeedbed: typeof Real.loadRecordedSeedbed = async (gardenId) => {
  fixture().seedbedReads = (fixture().seedbedReads ?? 0) + 1;
  await passGate(fixture().seedbedLoad, activityFailure);
  return clone((fixture().seedbedEvents ?? []).filter((event) => !event.gardenId || event.gardenId === gardenId));
};

export const recordSeedbedAdjustment: typeof Real.recordSeedbedAdjustment = async (gardenId, requestId, details) => {
  const data = fixture();
  await passGate(data.adjustmentSave, activityFailure);
  // The database replays a request it knows: the adjustment's activity has the request's id.
  const replayed = data.activities?.find((activity) => activity.id === requestId);
  if (replayed) return clone(replayed);
  const crop = (data.seedbedEvents ?? [])
    .flatMap((event) => event.changes)
    .find((change) => cropSelectionKey(change.crop) === details.cropKey)?.crop;
  if (!crop) throw activityFailure(refusal(errorCodes.invalidInput));
  const activity = {
    id: requestId,
    gardenId,
    bedId: '',
    status: 'completed',
    version: 1,
    order: (data.activities?.length ?? 0) + 1,
    plannedDate: details.date,
    completedDate: details.date,
    completedNotes: details.notes,
    notes: details.notes,
    title: details.title,
    activityType: details.kind,
  } as FixtureActivity;
  addSeedbedEvent({
    id: requestId,
    gardenId,
    activityId: activity.id,
    date: details.date,
    notes: details.notes,
    kind: details.kind,
    changes: [
      {
        crop,
        sown: 0,
        transplanted: 0,
        lost: details.kind === 'seedbed_loss' ? details.count : 0,
        discarded: details.kind === 'seedbed_discard' ? details.count : 0,
      },
    ],
  });
  (data.activities ??= []).push(activity);
  keepWorkPhotos(activity.id, details.photoPaths);
  answer('saveSeedbedAdjustment', activityFailure);
  return clone(activity);
};

standsInFor<typeof Real>({ loadRecordedSeedbed, recordSeedbedAdjustment });
