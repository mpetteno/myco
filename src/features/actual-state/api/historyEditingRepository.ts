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
import type { HistoryDraft } from '@/features/actual-state/types/historyDraft';
import { storageError, validationError } from '@/shared/errors/gardenErrors';
import { getSupabaseClient } from '@/shared/supabase/client';
import { errorCodes, errorCodeOf } from '@/shared/supabase/errorCodes';
import { browserTimeZone } from '@/shared/supabase/timeZone';

import { historyError } from './historyErrors';
import { parseHistorySnapshot } from './historyRepository';

/** The record's new content: the garden as it was, and its date, title and notes. */
export type RecordChange = {
  readonly eventId: string;
  readonly document: GardenDocument;
  readonly details: GardenEventDetails;
};

export async function saveHistoricalEvent(
  gardenId: string,
  draft: HistoryDraft,
  { eventId, document, details }: RecordChange,
  requestId: string,
): Promise<GardenEventSnapshot> {
  const problem = validationError((t) => validateEventDetails(details, t) ?? validateGarden(document, t));
  if (problem) throw problem;
  const { data, error } = await getSupabaseClient()
    .rpc('save_garden_record', {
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
    })
    .single();
  if (errorCodeOf(error) === errorCodes.bedConflict) throw storageError('history.editBedConflict');
  if (error) throw historyError(error);
  return parseHistorySnapshot(data);
}

export async function deleteHistoryEntry(
  gardenId: string,
  eventId: string,
  version: number,
  requestId: string,
): Promise<void> {
  const { error } = await getSupabaseClient().rpc('delete_garden_record', {
    p_garden_id: gardenId,
    p_record_id: eventId,
    p_record_version: version,
    p_request_id: requestId,
  });
  if (error) throw historyError(error);
}
