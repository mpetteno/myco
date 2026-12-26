/*
 * Records a draft or a plant outcome in a garden's history. A refusal of any draft or activity
 * function becomes the app's error in the words of activityTexts (activityErrors.ts). Each write checks
 * the caller and what the person last saw. See docs/database.md, "Functions the app calls".
 */

import type { DraftSource } from '@/domain/activities/drafts';
import type { PlantOutcomeInput } from '@/domain/records/plantOutcomes';
import type { RecordedWork, RecordWithScene } from '@/domain/records/records';
import { call } from '@/shared/supabase/database';
import { errorCodes } from '@/shared/supabase/errorCodes';
import { browserTimeZone } from '@/shared/supabase/timeZone';

import { activityTexts } from './activityErrors';
import { recordWithSceneFromRow } from './recordRepository';

/** What happened to which plants of a bed, and the record's title. */
export type OutcomeRecord = { readonly bedId: string; readonly outcome: PlantOutcomeInput; readonly title: string };

/** Where a draft is recorded: one bed, or the whole garden when `bedId` is empty. */
export type DraftRecordTarget = { readonly bedId: string; readonly recordId: string; readonly requestId: string };

/**
 * `layout` is the record on screen: the database refuses the outcome when the garden has a newer
 * one. `recordId` is the new record's id, so a retry finds the record it made.
 */
export async function recordPlantOutcome(
  layout: RecordWithScene,
  { bedId, outcome, title }: OutcomeRecord,
  recordId: string,
): Promise<RecordWithScene> {
  const data = await call(
    'record_garden_plant_outcome',
    {
      p_garden_id: layout.gardenId,
      p_seen_record_id: layout.id,
      p_seen_record_version: layout.version,
      p_record_id: recordId,
      p_occurred_on: outcome.occurredOn,
      p_time_zone: browserTimeZone(),
      p_bed_id: bedId,
      p_area_id: outcome.areaId,
      p_groups: outcome.groups,
      p_outcome: outcome.kind,
      p_title: title,
      p_notes: outcome.notes,
      p_photo_path: outcome.photoPath ?? null,
    },
    { oneRow: true, texts: { ...activityTexts, [errorCodes.invalidInput]: 'plants.outcomeInvalid' } },
  );
  return recordWithSceneFromRow(data);
}

export async function recordDraft(
  source: DraftSource,
  details: RecordedWork,
  { bedId, recordId, requestId }: DraftRecordTarget,
): Promise<RecordWithScene> {
  const data = await call(
    'record_garden_draft',
    {
      p_garden_id: source.garden.id,
      p_draft_id: source.draftId ?? null,
      p_draft_version: source.version,
      p_record_id: recordId,
      p_request_id: requestId,
      p_date: details.date,
      p_title: details.title,
      p_notes: details.notes,
      p_bed_id: bedId || null,
      p_time_zone: browserTimeZone(),
      p_photo_path: details.photoPath ?? null,
    },
    { oneRow: true, texts: activityTexts },
  );
  return recordWithSceneFromRow(data);
}
