/*
 * The stand-in for recordCorrectionRepository in the UI tests: an edit or a deletion is logged in
 * `historyEdits` or `historyDeletes`, applied to `historyEvents`, and refused as a conflict,
 * through the app's own history errors, when the record's version moved on. An edit sent again
 * with its request id is answered with the record it made. A deletion first awaits the
 * `historyDelete` gate.
 */

import type { GardenEventSnapshot } from '@/domain/records/gardenHistory';
import { historyTexts } from '@/features/records/api/historyErrors';
import type * as Real from '@/features/records/api/recordCorrectionRepository';

import { wordedBy } from './failures';
import { answer, clone, fixture, logTo, passGate, refusal, replayed, standsInFor, wroteRow } from './fixture';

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

export const saveRecord: typeof Real.saveRecord = async (gardenId, record, change, requestId) => {
  const { document, details } = change;
  const eventId = record.id;
  const data = fixture();
  logTo('historyEdits', clone({ gardenId, record, document, details: { ...details }, eventId, requestId }));
  const stored = data.historyEvents?.find((item) => item.id === eventId);
  const row = `record ${eventId}`;
  // The database replays the record's last request, by what it hashes, before it checks the version.
  if (replayed(row, requestId, { document, details }, historyFailure) && stored) return clone(stored);
  if (stored && (stored.eventVersion ?? 1) !== record.eventVersion) throw stale();
  wroteRow(row, requestId, { document, details });
  const event = {
    ...record,
    ...details,
    id: eventId,
    gardenId,
    kind: record.kind,
    bedId: record.bedId,
    status: 'completed',
    eventVersion: stored ? (stored.eventVersion ?? 1) + 1 : 1,
    order: stored?.order ?? (data.historyEvents?.length ?? 0) + 1,
    sourceVersion: 1,
    recordedAt: stored?.recordedAt ?? '2026-11-16T12:00:00Z',
    document: clone(document),
  } as GardenEventSnapshot;
  data.historyEvents = [...(data.historyEvents ?? []).filter((item) => item.id !== eventId), event];
  answer('saveCorrection', historyFailure);
  return event;
};

standsInFor<typeof Real>({ deleteRecord, saveRecord });
