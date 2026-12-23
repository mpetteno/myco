/*
 * The stand-in for recordCorrectionRepository in the UI tests: an edit or a deletion is logged in
 * `recordEdits` or `historyDeletes`, applied to `records`, and refused as a conflict,
 * through the app's own history errors, when the record's version moved on. An edit sent again
 * with its request id is answered with the record it made. A deletion first awaits the
 * `historyDelete` gate.
 */

import type { RecordWithScene } from '@/domain/records/records';
import type * as Real from '@/features/records/api/recordCorrectionRepository';
import { recordTexts } from '@/features/records/api/recordErrors';
import { sameData } from '@/shared/types/sameData';

import { changeBetween } from './composterRepository';
import { wordedBy } from './failures';
import { answer, clone, fixture, logTo, passGate, refusal, replayed, standsInFor, wroteRow } from './fixture';

// A failure as the real repository throws it.
const recordFailure = wordedBy(recordTexts);

const stale = () => recordFailure(refusal('40001'));

export const deleteRecord: typeof Real.deleteRecord = async (gardenId, recordId, version, requestId) => {
  const data = fixture();
  logTo('historyDeletes', { gardenId, recordId, version, requestId });
  await passGate(data.historyDelete, recordFailure);
  const record = data.records?.find((item) => item.id === recordId);
  if (record && (record.version ?? 1) !== version) throw stale();
  data.records = data.records?.filter((item) => item.id !== recordId);
};

export const saveRecord: typeof Real.saveRecord = async (gardenId, record, change, requestId) => {
  const { scene, details, wordsByApp } = change;
  const recordId = record.id;
  const data = fixture();
  logTo('recordEdits', clone({ gardenId, record, scene, details: { ...details }, wordsByApp, recordId, requestId }));
  const stored = data.records?.find((item) => item.id === recordId);
  const row = `record ${recordId}`;
  // The database replays the record's last request, by what it hashes, before it checks the version.
  if (replayed(row, requestId, { scene, details }, recordFailure) && stored) return clone(stored);
  if (stored && (stored.version ?? 1) !== record.version) throw stale();
  wroteRow(row, requestId, { scene, details });
  const corrected = {
    ...record,
    ...details,
    id: recordId,
    gardenId,
    kind: record.kind,
    bedId: record.bedId,
    status: 'completed',
    version: stored ? (stored.version ?? 1) + 1 : 1,
    order: stored?.order ?? (data.records?.length ?? 0) + 1,
    sourceVersion: 1,
    recordedAt: stored?.recordedAt ?? '2026-11-16T12:00:00Z',
    scene: clone(scene),
    composterChange: stored && changeAfter(stored, change, data.records ?? []),
  } as RecordWithScene;
  data.records = [...(data.records ?? []).filter((item) => item.id !== recordId), corrected];
  answer('saveCorrection', recordFailure);
  return corrected;
};

// What a composter's record says once corrected: the database works it out again from the record
// before it, unless a person gave the record other words.
function changeAfter(
  stored: RecordWithScene,
  { scene, details, wordsByApp }: Real.RecordChange,
  records: readonly RecordWithScene[],
): RecordWithScene['composterChange'] {
  const { composterChange: kept, date, order } = stored;
  if (!kept || kept.reworded) return kept;
  if (!wordsByApp && (details.title !== stored.title || details.notes !== stored.notes))
    return { ...kept, reworded: true };
  const after = scene.composters ?? [];
  if (sameData(stored.scene.composters ?? [], after)) return kept;
  const before = records
    .filter((item) => item.date < date || (item.date === date && item.order < order))
    .sort((a, b) => b.date.localeCompare(a.date) || b.order - a.order)[0];
  return changeBetween(before?.scene.composters ?? [], after) ?? { kind: 'layout' };
}

standsInFor<typeof Real>({ deleteRecord, saveRecord });
