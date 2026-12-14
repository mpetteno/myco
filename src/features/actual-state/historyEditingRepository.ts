import { validateGarden } from '@/domain/gardens/gardenDocument';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { GardenEventSnapshot, GardenEventDetails } from '@/domain/records/gardenHistory';
import { validateEventDetails } from '@/domain/records/gardenHistory';
import { GardenStorageError, storageError } from '@/shared/errors/gardenErrors';
import { getSupabaseClient } from '@/shared/supabase/client';
import { errorCodes, errorCodeOf } from '@/shared/supabase/errorCodes';

import type { HistoryDraft } from './historyDraft';
import { historyError, parseHistorySnapshot } from './historyRepository';

export async function saveHistoricalEvent(
  gardenId: string,
  draft: HistoryDraft,
  document: GardenDocument,
  details: GardenEventDetails,
  eventId: string,
  requestId: string,
): Promise<GardenEventSnapshot> {
  const problem = validateEventDetails(details) ?? validateGarden(document);
  if (problem) throw new GardenStorageError(problem);
  const { data, error } = await getSupabaseClient()
    .rpc('save_garden_record', {
      p_garden_id: gardenId,
      p_record_id: eventId,
      p_record_version: draft.event?.eventVersion ?? null,
      p_request_id: requestId,
      p_record_date: details.date,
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
