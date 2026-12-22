/*
 * Corrects and deletes one record of a garden, through save_garden_record and
 * delete_garden_record. Each call names the version of the record the person saw and a request
 * id, so a retry is safe and a stale version is refused; the database keeps the previous version
 * in garden_record_revisions. See docs/history.md, "Correct and delete history".
 */

import { validateGarden } from '@/domain/gardens/gardenDocument';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { GardenEventSnapshot, GardenEventDetails } from '@/domain/records/gardenHistory';
import { validateEventDetails } from '@/domain/records/gardenHistory';
import type { HistoryDraft } from '@/features/records/types/historyDraft';
import { invalidError, validationError } from '@/shared/errors/dataError';
import { call } from '@/shared/supabase/database';
import { errorCodes } from '@/shared/supabase/errorCodes';
import { browserTimeZone } from '@/shared/supabase/timeZone';

import { historyTexts } from './historyErrors';
import { recordWithSceneFromRow } from './recordRepository';

/** The record's new content: the garden as it was, and its date, title and notes. */
export type RecordChange = {
  readonly eventId: string;
  readonly document: GardenDocument;
  readonly details: GardenEventDetails;
};

export async function saveRecord(
  gardenId: string,
  draft: HistoryDraft,
  { eventId, document, details }: RecordChange,
  requestId: string,
): Promise<GardenEventSnapshot> {
  const problem = validationError((t) => validateEventDetails(details, t)) ?? invalidError(validateGarden(document));
  if (problem) throw problem;
  const data = await call(
    'save_garden_record',
    {
      p_garden_id: gardenId,
      p_record_id: eventId,
      p_record_version: draft.event?.eventVersion ?? null,
      p_request_id: requestId,
      p_record_date: details.date,
      p_time_zone: browserTimeZone(),
      p_title: details.title.trim(),
      p_notes: details.notes.trim(),
      p_document: document,
      p_kind: draft.kind,
      p_bed_id: draft.bedId ?? null,
    },
    { oneRow: true, texts: { ...historyTexts, [errorCodes.bedConflict]: 'history.editBedConflict' } },
  );
  return recordWithSceneFromRow(data);
}

export async function deleteRecord(
  gardenId: string,
  eventId: string,
  version: number,
  requestId: string,
): Promise<void> {
  await call(
    'delete_garden_record',
    {
      p_garden_id: gardenId,
      p_record_id: eventId,
      p_record_version: version,
      p_request_id: requestId,
    },
    { texts: historyTexts },
  );
}
