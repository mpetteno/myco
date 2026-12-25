/*
 * The stand-in for recordCorrectionRepository in the UI tests: an edit or a deletion is logged in
 * `recordEdits` or `historyDeletes`, applied to `records`, and refused as a conflict,
 * through the app's own history errors, when the record's version moved on. An edit sent again
 * with its request id is answered with the record it made. A deletion first awaits the
 * `historyDelete` gate. A bed's new name is logged in `bedRenames` and, as in the database,
 * written in every record, draft and activity that calls the bed by the old one.
 */

import { withBedRenamed } from '@/domain/gardens/bedRename';
import type { RecordWithScene } from '@/domain/records/records';
import type * as Real from '@/features/records/api/recordCorrectionRepository';
import { recordTexts } from '@/features/records/api/recordErrors';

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
  const { scene, details } = change;
  const recordId = record.id;
  const data = fixture();
  logTo('recordEdits', clone({ gardenId, record, scene, details: { ...details }, recordId, requestId }));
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
  } as RecordWithScene;
  data.records = [...(data.records ?? []).filter((item) => item.id !== recordId), corrected];
  answer('saveCorrection', recordFailure);
  return corrected;
};

export const renameBed: typeof Real.renameBed = async (layout, { bedId, name }, requestId) => {
  const data = fixture();
  logTo('bedRenames', { recordId: layout.id, version: layout.version, bedId, name, requestId });
  const stored = data.records?.find((item) => item.id === layout.id);
  const row = `record ${layout.id}`;
  if (replayed(row, requestId, { bedId, name }, recordFailure) && stored) return clone(stored);
  if (!stored || stored.version !== layout.version) throw stale();
  wroteRow(row, requestId, { bedId, name });
  const was = stored.scene.beds.find((bed) => bed.id === bedId)?.name ?? '';
  const rename = { bedId, was, name };
  for (const record of data.records ?? []) {
    const scene = withBedRenamed(record.scene, rename);
    if (scene !== record.scene) Object.assign(record, { scene, version: record.version + 1 });
  }
  for (const draft of data.drafts ?? []) {
    const document = withBedRenamed(draft.document, rename);
    if (document !== draft.document) Object.assign(draft, { document, version: draft.version + 1 });
  }
  for (const activity of data.activities ?? [])
    if (activity.bedId === bedId && activity.bedName === was) activity.bedName = name;
  answer('saveBedName', recordFailure);
  return clone(stored);
};

standsInFor<typeof Real>({ deleteRecord, renameBed, saveRecord });
