/*
 * The stand-in for recordedSeedbedRepository in the UI tests: seedbed events live in the
 * fixture's `seedbedEvents`, and a loss or discard adds a completed activity to `tasks` as the
 * database would. `addSeedbedEvent` is shared with the activity stand-in.
 */

import { plantSelectionKey } from '@/domain/layout/cropSnapshot';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { timelineTexts } from '@/features/records/api/timelineErrors';
import type * as Real from '@/features/seedbed/api/recordedSeedbedRepository';
import { errorCodes } from '@/shared/supabase/errorCodes';

import { wordedBy } from './failures';
import { answer, clone, fixture, passGate, refusal, standsInFor } from './fixture';
import type { FixtureTask } from './fixture';

// A failure as the real repository throws it.
const timelineFailure = wordedBy(timelineTexts);

/** Adds `event` to the seedbed, after the events already there. */
export function addSeedbedEvent(event: Omit<SeedbedEvent, 'order'> & { gardenId?: string }): void {
  const data = fixture();
  data.seedbedEvents ??= [];
  data.seedbedEvents.push({ ...event, changes: [...event.changes], order: data.seedbedEvents.length + 1 });
}

export const loadRecordedSeedbed: typeof Real.loadRecordedSeedbed = async (gardenId) => {
  fixture().seedbedReads = (fixture().seedbedReads ?? 0) + 1;
  await passGate(fixture().seedbedLoad, timelineFailure);
  return clone((fixture().seedbedEvents ?? []).filter((event) => !event.gardenId || event.gardenId === gardenId));
};

export const recordSeedbedAdjustment: typeof Real.recordSeedbedAdjustment = async (gardenId, requestId, details) => {
  const data = fixture();
  await passGate(data.adjustmentSave, timelineFailure);
  // The database replays a request it knows: the adjustment's task has the request's id.
  const replayed = data.tasks?.find((task) => task.id === requestId);
  if (replayed) return clone(replayed);
  const plant = (data.seedbedEvents ?? [])
    .flatMap((event) => event.changes)
    .find((change) => plantSelectionKey(change.crop) === details.cropKey)?.crop;
  if (!plant) throw timelineFailure(refusal(errorCodes.invalidInput));
  const task = {
    id: requestId,
    gardenId,
    bedId: '',
    status: 'completed',
    version: 1,
    order: (data.tasks?.length ?? 0) + 1,
    plannedDate: details.date,
    completedDate: details.date,
    completedNotes: details.notes,
    notes: details.notes,
    title: details.title,
    activityType: details.kind,
  } as FixtureTask;
  addSeedbedEvent({
    id: requestId,
    gardenId,
    taskId: task.id,
    date: details.date,
    notes: details.notes,
    kind: details.kind,
    changes: [
      {
        crop: plant,
        sown: 0,
        transplanted: 0,
        lost: details.kind === 'seedbed_loss' ? details.count : 0,
        discarded: details.kind === 'seedbed_discard' ? details.count : 0,
      },
    ],
  });
  (data.tasks ??= []).push(task);
  answer('saveSeedbedAdjustment', timelineFailure);
  return clone(task);
};

standsInFor<typeof Real>({ loadRecordedSeedbed, recordSeedbedAdjustment });
