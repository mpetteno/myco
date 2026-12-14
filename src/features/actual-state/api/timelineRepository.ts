/*
 * Records a draft or a plant outcome in a garden's history, and turns the refusal codes of every
 * draft and activity function into the app's error (timelineError). Each write checks the caller
 * and what the person last saw. See docs/database.md, "Functions the app calls".
 */

import type { DraftSource } from '@/domain/activities/gardenTimeline';
import type { GardenEventDetails, GardenEventSnapshot } from '@/domain/records/gardenHistory';
import type { PlantOutcomeInput } from '@/domain/records/plantOutcomes';
import { GardenStorageError, storageError, storageErrorForCode } from '@/shared/errors/gardenErrors';
import type { CodeMessages } from '@/shared/errors/gardenErrors';
import { getSupabaseClient } from '@/shared/supabase/client';
import { errorCodeOf, errorCodes } from '@/shared/supabase/errorCodes';

import { parseHistorySnapshot } from './historyRepository';

export type Row = Record<string, unknown>;

/** What happened to which plants of a bed, and the record's title. */
export type OutcomeRecord = { readonly bedId: string; readonly outcome: PlantOutcomeInput; readonly title: string };

/** Where a draft is recorded: one bed, or the whole garden when `bedId` is empty. */
export type DraftRecordTarget = { readonly bedId: string; readonly recordId: string; readonly requestId: string };

const timelineMessages: CodeMessages = {
  [errorCodes.activityPrerequisite]: 'timeline.activityPrerequisite',
  [errorCodes.activityGeometry]: 'timeline.activityGeometry',
  [errorCodes.activityBackdated]: 'timeline.activityBackdated',
  [errorCodes.activityAlreadyPlanned]: 'timeline.activityPlanned',
  [errorCodes.draftVersionRecorded]: 'timeline.draftVersionRecorded',
  [errorCodes.greenManureNotSown]: 'greenManure.waitForSowing',
  [errorCodes.greenManureCutLinked]: 'greenManure.removeCutFirst',
  [errorCodes.greenManureLayerLimit]: 'greenManure.layerLimit',
  [errorCodes.greenManureCutUnavailable]: 'greenManure.cutUnavailable',
  [errorCodes.greenManureCutBeforeSowing]: 'greenManure.cutDateOrder',
  [errorCodes.productUnavailable]: 'ground.chooseActive',
  [errorCodes.footprintChanged]: 'ground.footprintChanged',
  [errorCodes.recordDateInFuture]: 'timeline.recordFutureDate',
  [errorCodes.draftHasOpenActivities]: 'workspace.draftClosePending',
  [errorCodes.draftClosed]: 'workspace.draftReopenRequired',
  [errorCodes.transplantPositionsInvalid]: 'timeline.invalidTransplantPositions',
  [errorCodes.transplantAlreadyScheduled]: 'timeline.transplantDateAlreadyScheduled',
  [errorCodes.seedbedBalanceExceeded]: 'seedbed.balanceExceeded',
  [errorCodes.seedbedQuantitiesInvalid]: 'seedbed.checkQuantities',
  [errorCodes.rowChanged]: 'timeline.conflict',
  [errorCodes.notAllowed]: 'timeline.denied',
  [errorCodes.notFound]: 'timeline.denied',
  [errorCodes.bedConflict]: 'history.bedConflict',
  [errorCodes.invalidInput]: 'timeline.invalid',
  [errorCodes.checkFailed]: 'timeline.invalid',
  [errorCodes.numberOutOfRange]: 'timeline.invalid',
  [errorCodes.malformedValue]: 'timeline.invalid',
};

export function timelineError(problem: unknown): GardenStorageError {
  if (problem instanceof GardenStorageError) return problem;
  if (problem instanceof Error && !('code' in problem)) return new GardenStorageError(problem.message);
  return storageErrorForCode(problem, timelineMessages) ?? storageError('timeline.connection');
}

/** `layout` is the record on screen: the database refuses the outcome when the garden has a newer one. */
export async function recordPlantOutcome(
  layout: GardenEventSnapshot,
  { bedId, outcome, title }: OutcomeRecord,
  requestId: string,
): Promise<GardenEventSnapshot> {
  const { data, error } = await getSupabaseClient()
    .rpc('record_garden_plant_outcome', {
      p_garden_id: layout.gardenId,
      p_layout_id: layout.id,
      p_layout_version: layout.eventVersion ?? 1,
      p_record_id: requestId,
      p_occurred_on: outcome.occurredOn,
      p_time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      p_bed_id: bedId,
      p_area_id: outcome.areaId,
      p_groups: outcome.groups,
      p_outcome: outcome.kind,
      p_title: title,
      p_notes: outcome.notes,
    })
    .single();
  if (errorCodeOf(error) === errorCodes.invalidInput) throw storageError('plants.outcomeInvalid');
  if (error) throw timelineError(error);
  return parseHistorySnapshot(data);
}

export async function recordDraft(
  source: DraftSource,
  details: GardenEventDetails,
  { bedId, recordId, requestId }: DraftRecordTarget,
): Promise<GardenEventSnapshot> {
  const { data, error } = await getSupabaseClient()
    .rpc('record_garden_draft', {
      p_garden_id: source.garden.id,
      p_draft_id: source.draftId ?? null,
      p_draft_version: source.version,
      p_record_id: recordId,
      p_request_id: requestId,
      p_date: details.date,
      p_title: details.title,
      p_notes: details.notes,
      p_bed_id: bedId || null,
      p_time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    })
    .single();
  if (error) throw timelineError(error);
  return parseHistorySnapshot(data);
}

/** The same question as private.draft_version_recorded in the database: change the two together. */
export async function isDraftVersionRecorded(source: DraftSource): Promise<boolean> {
  if (!source.draftId) return false;
  const { data, error } = await getSupabaseClient()
    .from('garden_records')
    .select('id')
    .eq('garden_id', source.garden.id)
    .eq('source_draft_id', source.draftId)
    .eq('source_draft_version', source.version)
    .eq('kind', 'layout')
    .is('planned_date', null)
    .is('deleted_at', null)
    .limit(1);
  if (error) throw timelineError(error);
  return !!data.length;
}
