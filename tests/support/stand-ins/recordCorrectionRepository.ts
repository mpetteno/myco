/*
 * The stand-in for recordCorrectionRepository in the UI tests: an edit or a deletion is logged in
 * `historyEdits` or `historyDeletes`, applied to `historyEvents`, and refused as a conflict,
 * through the app's own history errors, when the record's version moved on. A deletion first
 * awaits the `historyDelete` gate.
 */

import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import { historyTexts } from '@/features/records/api/historyErrors';
import type * as Real from '@/features/records/api/recordCorrectionRepository';

import { wordedBy } from './failures';
import { clone, fixture, logTo, passGate, refusal, standsInFor } from './fixture';

// A failure as the real repository throws it.
const historyFailure = wordedBy(historyTexts);

const stale = () => historyFailure(refusal('40001'));

export const deleteRecord: typeof Real.deleteRecord = async (gardenId, eventId, version, requestId) => {
  const data = fixture();
  logTo('historyDeletes', { gardenId, eventId, version, requestId });
  await passGate(data.historyDelete, historyFailure);
  const event = data.historyEvents?.find((item) => item.id === eventId);
  if (event && (event.eventVersion ?? 1) !== version) throw stale();
  data.historyEvents = data.historyEvents?.filter((item) => item.id !== eventId);
};

export const saveRecord: typeof Real.saveRecord = async (gardenId, draft, change, requestId) => {
  const { eventId, document, details } = change;
  const data = fixture();
  logTo('historyEdits', clone({ gardenId, draft, document, details: { ...details }, eventId, requestId }));
  const stored = data.historyEvents?.find((item) => item.id === eventId);
  if (stored && (stored.eventVersion ?? 1) !== (draft.event?.eventVersion ?? 1)) throw stale();
  const event = {
    ...draft.event,
    ...details,
    id: eventId,
    gardenId,
    kind: draft.kind,
    bedId: draft.bedId,
    status: 'completed',
    eventVersion: stored ? (stored.eventVersion ?? 1) + 1 : 1,
    order: stored?.order ?? (data.historyEvents?.length ?? 0) + 1,
    sourceVersion: 1,
    recordedAt: stored?.recordedAt ?? '2026-11-16T12:00:00Z',
    document: clone(document),
  } as GardenEventSnapshot;
  data.historyEvents = [...(data.historyEvents ?? []).filter((item) => item.id !== eventId), event];
  return event;
};

standsInFor<typeof Real>({ deleteRecord, saveRecord });
