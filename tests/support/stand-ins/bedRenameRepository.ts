/*
 * The stand-in for bedRenameRepository in the UI tests: a bed's new name is logged in `bedRenames`
 * and, as in the database, written in every record, draft and activity that calls the bed by the
 * old one. It is refused as a conflict, through the app's own history errors, when the record's
 * version moved on, and a rename sent again with its request id is answered with the record.
 */

import { withBedRenamed } from '@/domain/gardens/bedRename';
import type * as Real from '@/features/records/api/bedRenameRepository';
import { recordTexts } from '@/features/records/api/recordErrors';

import { wordedBy } from './failures';
import { answer, clone, fixture, logTo, refusal, replayed, standsInFor, wroteRow } from './fixture';

// A failure as the real repository throws it.
const recordFailure = wordedBy(recordTexts);

const stale = () => recordFailure(refusal('40001'));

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

standsInFor<typeof Real>({ renameBed });
