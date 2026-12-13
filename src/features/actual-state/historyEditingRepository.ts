import { validateGarden } from '@/domain/gardens/gardenDocument';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { validateEventDetails } from '@/domain/records/gardenHistory';
import type { GardenEventDetails } from '@/domain/records/gardenHistory';
import { GardenStorageError } from '@/shared/errors/gardenErrors';
import { getSupabaseClient } from '@/shared/supabase/client';

import type { HistoryDraft } from './historyDraft';
import { historyError, parseHistorySnapshot } from './historyRepository';

export async function saveHistoricalEvent(
  gardenId: string,
  draft: HistoryDraft,
  document: GardenDocument,
  details: GardenEventDetails,
  eventId: string,
  requestId: string,
) {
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
  if (error?.code === 'P0001')
    throw new GardenStorageError(
      'This bed conflicts with the recorded garden on that date. Start a new draft from the intended calendar date and check its position and size.',
      false,
      'history.editBedConflict',
    );
  if (error) throw historyError(error);
  return parseHistorySnapshot(data);
}

export async function deleteHistoryEntry(gardenId: string, eventId: string, version: number, requestId: string) {
  const { error } = await getSupabaseClient().rpc('delete_garden_record', {
    p_garden_id: gardenId,
    p_record_id: eventId,
    p_record_version: version,
    p_request_id: requestId,
  });
  if (error) throw historyError(error);
}
