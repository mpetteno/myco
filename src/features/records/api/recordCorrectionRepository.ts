/*
 * Corrects and deletes one record of a garden, through save_garden_record and
 * delete_garden_record. Each call names the version of the record the person saw and a request
 * id, so a retry is safe and a stale version is refused; the database keeps the previous version
 * in garden_record_revisions. See docs/actual-state.md, "Correct and delete history".
 */

import { validateGarden } from '@/domain/gardens/gardenDocument';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { GardenRecord, RecordWithScene, RecordDetails } from '@/domain/records/records';
import { validateRecordDetails } from '@/domain/records/records';
import { invalidError } from '@/shared/errors/dataError';
import { call } from '@/shared/supabase/database';
import { errorCodes } from '@/shared/supabase/errorCodes';
import { browserTimeZone } from '@/shared/supabase/timeZone';

import { recordTexts } from './recordErrors';
import { recordWithSceneFromRow } from './recordRepository';

/** The record's new content: the garden as it was, and its date, title and notes. */
export type RecordChange = {
  readonly scene: GardenDocument;
  readonly details: RecordDetails;
  /** Whether the title and the notes are the ones the app wrote: a composter's record then stays worded for each reader. */
  readonly wordsByApp: boolean;
};

/** Corrects `record`, the version the person saw: its kind and bed stay. */
export async function saveRecord(
  gardenId: string,
  record: GardenRecord,
  { scene, details, wordsByApp }: RecordChange,
  requestId: string,
): Promise<RecordWithScene> {
  const problem = invalidError(validateRecordDetails(details)) ?? invalidError(validateGarden(scene));
  if (problem) throw problem;
  const data = await call(
    'save_garden_record',
    {
      p_garden_id: gardenId,
      p_record_id: record.id,
      p_record_version: record.version,
      p_request_id: requestId,
      p_record_date: details.date,
      p_time_zone: browserTimeZone(),
      p_title: details.title.trim(),
      p_notes: details.notes.trim(),
      p_document: scene,
      p_kind: record.kind,
      p_bed_id: record.bedId ?? null,
      p_words_by_app: wordsByApp,
    },
    { oneRow: true, texts: { ...recordTexts, [errorCodes.bedConflict]: 'record.correctionBedConflict' } },
  );
  return recordWithSceneFromRow(data);
}

export async function deleteRecord(
  gardenId: string,
  recordId: string,
  version: number,
  requestId: string,
): Promise<void> {
  await call(
    'delete_garden_record',
    {
      p_garden_id: gardenId,
      p_record_id: recordId,
      p_record_version: version,
      p_request_id: requestId,
    },
    { texts: recordTexts },
  );
}
