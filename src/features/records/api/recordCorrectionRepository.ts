/*
 * Corrects and deletes one record of a garden, through save_garden_record and
 * delete_garden_record, and renames a bed in all of them, through rename_garden_bed. Each call
 * names the version of the record the person saw and a request id, so a retry is safe and a stale
 * version is refused; for a correction and a deletion the database keeps the previous version
 * in garden_record_revisions. See docs/actual-state.md, "Correct and delete history" and
 * "Rename a bed".
 */

import type { BedRename } from '@/domain/gardens/bedRename';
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
};

/** Corrects `record`, the version the person saw: its kind and bed stay. */
export async function saveRecord(
  gardenId: string,
  record: GardenRecord,
  { scene, details }: RecordChange,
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
    },
    { oneRow: true, texts: { ...recordTexts, [errorCodes.bedConflict]: 'record.correctionBedConflict' } },
  );
  return recordWithSceneFromRow(data);
}

/**
 * Gives a bed its new name on every day and in every draft and plan that calls it by the old one.
 * `layout` is the latest record, as the person saw it: the answer is that record, renamed.
 */
export async function renameBed(
  layout: RecordWithScene,
  { bedId, name }: Omit<BedRename, 'was'>,
  requestId: string,
): Promise<RecordWithScene> {
  const data = await call(
    'rename_garden_bed',
    {
      p_garden_id: layout.gardenId,
      p_bed_id: bedId,
      p_seen_record_id: layout.id,
      p_seen_record_version: layout.version,
      p_request_id: requestId,
      p_name: name,
    },
    { oneRow: true, texts: { ...recordTexts, [errorCodes.invalidInput]: 'editor.bedNameInvalid' } },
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
