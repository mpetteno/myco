/*
 * Reads one activity, and calls the database functions that add one without a draft, and that review, schedule, revise, unplan,
 * complete and record a draft's activities. Completing or recording answers the activity and the
 * record it made, from one call. Every column of an activity or a record is checked as it is
 * read; the draft review is taken whole, as the database composes it. See docs/database.md,
 * "Functions the app calls".
 */

import type { ActivityDetails, Activity, ListedActivity } from '@/domain/activities/activities';
import { validActivityChanges } from '@/domain/activities/activityProposals';
import type { ActivityReview, ActivityToSchedule } from '@/domain/activities/activityProposals';
import type { AmendmentToSpread } from '@/domain/activities/amendments';
import type { CareLink } from '@/domain/activities/careLink';
import type { DraftSource } from '@/domain/activities/drafts';
import type { TransplantBatch } from '@/domain/activities/transplantPositions';
import { validDocumentShape } from '@/domain/gardens/gardenDocument';
import type { RecordedWork, RecordWithScene } from '@/domain/records/records';
import { isSeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedActual } from '@/domain/seedbed/recordedSeedbed';
import { getSupabaseClient } from '@/shared/supabase/client';
import { call, dataOf, readOne } from '@/shared/supabase/database';
import { checked, isTextList, optionalInteger, optionalText, rowOf, rowsOf } from '@/shared/supabase/rows';
import type { DatabaseRow } from '@/shared/supabase/rows';
import { browserTimeZone } from '@/shared/supabase/timeZone';
import type { Mutable } from '@/shared/types/mutable';

import { activityTexts } from './activityErrors';
import { activityFromRow, draftSourceFromRow } from './activityListRepository';
import { recordWithSceneFromRow } from './recordRepository';

/** What a completed activity actually used: seedbed counts, or the materials spread where they differ from the planned ones. */
export type ActualResult = {
  readonly actual?: readonly SeedbedActual[];
  readonly amendments?: readonly AmendmentToSpread[];
};

/** An activity done, and the record it made: none for work that changes no layout. */
export type Completion = { readonly activity: Activity; readonly record: RecordWithScene | null };

/** A draft version and the review of its activities that the person saw on a given day. */
export type ReviewedDraft = { readonly source: DraftSource; readonly review: ActivityReview };

/** One activity of a reviewed draft, recorded as done. */
export type ActivityRecord = {
  readonly row: ActivityToSchedule;
  readonly details: RecordedWork;
  readonly actual?: readonly SeedbedActual[];
};

/** Care or other work no draft holds: planned for its day, or already done on it. */
export type AddedWork = {
  readonly details: ActivityDetails & {
    readonly amendments?: readonly AmendmentToSpread[];
    /** For care on a bed that carries out a care rule of the catalogue. */
    readonly care?: CareLink;
  };
  readonly done: boolean;
  /** The photos of work already done. */
  readonly photoPaths?: readonly string[];
};

/** One of several activities recorded together: a row of the plan, or one already scheduled. */
export type WorkToRecord = ActivityToSchedule | { readonly activityId: string };

// Everything a planned or completed activity needs to be opened, revised or completed.
const activityColumns =
  'id,garden_id,activity_order,bed_id,bed_name,area_id,area_number,activity_type,planned_date,title,notes,status,version,completed_date,completed_notes,completion_record_id,work_recap,work_items,planned_snapshot,activity_changes,source_draft_id,source_draft_version,seedbed_lines,sowing_batch_id,green_manure_sowing,green_manure_cut,completed_transplant_positions,completed_transplant_seedbed_count,amendments,completed_amendments,care,area_numbers';

export async function loadActivity(id: string): Promise<Activity> {
  const client = getSupabaseClient();
  const row = await readOne(
    client.from('garden_activities').select(activityColumns).eq('id', id).maybeSingle(),
    activityTexts,
  );
  const selected: Mutable<Activity> = plannedActivityFromRow(row);
  if (selected.greenManureCut && selected.status === 'planned') {
    const sowing = await dataOf(
      client
        .from('garden_activities')
        .select('planned_date,completed_date')
        .eq('id', selected.greenManureCut.sowingId)
        .maybeSingle(),
      activityTexts,
    );
    const dates = sowing ? rowOf(sowing) : undefined;
    selected.greenManureSownOn =
      dates && (optionalText(dates, 'completed_date') ?? optionalText(dates, 'planned_date'));
  }
  return selected;
}

export const reviseActivity = (current: Activity, details: ActivityDetails, requestId: string): Promise<Activity> =>
  reviseOrCancel(current, details, { requestId, cancel: false });

/** Cancels a planned activity. The details are saved with it, as the person left them in the dialog. */
export const cancelActivity = (current: Activity, details: ActivityDetails, requestId: string): Promise<Activity> =>
  reviseOrCancel(current, details, { requestId, cancel: true });

export async function reviseTransplantBatch(
  current: Activity,
  batch: TransplantBatch,
  date: string,
  requestId: string,
): Promise<Activity> {
  const data = await call(
    'revise_garden_transplant',
    {
      p_garden_id: current.gardenId,
      p_activity_id: current.id,
      p_expected_version: current.version,
      p_request_id: requestId,
      p_planned_date: date,
      p_batch: batch,
    },
    { oneRow: true, texts: activityTexts },
  );
  return plannedActivityFromRow(rowOf(data));
}

export async function completeActivity(
  current: Activity,
  details: RecordedWork,
  requestId: string,
  { actual, amendments }: ActualResult = {},
): Promise<Completion> {
  // The server knows the kind of activity; the actual result is seedbed counts, or nothing.
  const seedbed = isSeedbedActivityType(current.activityType);
  const data = await call(
    'complete_garden_activity',
    {
      p_garden_id: current.gardenId,
      p_activity_id: current.id,
      p_expected_version: current.version,
      p_request_id: requestId,
      p_completed_date: details.date,
      p_time_zone: browserTimeZone(),
      p_notes: details.notes,
      p_confirmed: true,
      p_actual: seedbed ? (actual ?? []) : null,
      p_photo_paths: details.photoPaths ?? [],
      p_amendments: amendments ?? null,
    },
    { texts: activityTexts },
  );
  return completionOf(data);
}

/** Changes the materials to spread of a planned activity, or those spread by one that is done. */
export async function saveAmendments(
  current: ListedActivity,
  amendments: readonly AmendmentToSpread[],
  requestId: string,
): Promise<Activity> {
  const data = await call(
    'save_garden_amendments',
    {
      p_garden_id: current.gardenId,
      p_activity_id: current.id,
      p_expected_version: current.version,
      p_request_id: requestId,
      p_amendments: amendments,
    },
    { oneRow: true, texts: activityTexts },
  );
  return plannedActivityFromRow(rowOf(data));
}

/** The draft against the garden as recorded up to today in the browser's time zone. */
export async function reviewDraftActivities(source: DraftSource): Promise<ActivityReview> {
  const data = await call(
    'review_garden_draft',
    {
      p_garden_id: source.garden.id,
      p_draft_id: source.draftId,
      p_version: source.version,
      p_time_zone: browserTimeZone(),
    },
    { texts: activityTexts },
  );
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the database composes the review and the planner reads it whole; a guard would be a second model of it
  return data as ActivityReview;
}

export async function scheduleDraftActivities(
  { source, review }: ReviewedDraft,
  activities: readonly ActivityToSchedule[],
  requestId: string,
): Promise<Activity[]> {
  const data = await call(
    'schedule_garden_activities',
    {
      p_garden_id: source.garden.id,
      p_draft_id: source.draftId,
      p_version: source.version,
      p_time_zone: browserTimeZone(),
      p_seen_record_id: review.baseId,
      p_seen_record_version: review.baseVersion,
      p_request_id: requestId,
      p_activities: activities,
    },
    { texts: activityTexts },
  );
  return rowsOf(data).map(plannedActivityFromRow);
}

export async function recordDraftActivity(
  { source, review }: ReviewedDraft,
  { row, details, actual }: ActivityRecord,
  requestId: string,
): Promise<Completion> {
  const data = await call(
    'record_garden_activity',
    {
      p_garden_id: source.garden.id,
      p_draft_id: source.draftId,
      p_version: source.version,
      p_time_zone: browserTimeZone(),
      p_seen_record_id: review.baseId,
      p_seen_record_version: review.baseVersion,
      p_request_id: requestId,
      p_activity: row,
      p_completed_date: details.date,
      p_notes: details.notes,
      p_confirmed: true,
      p_actual: actual ?? null,
      p_photo_paths: details.photoPaths ?? [],
    },
    { texts: activityTexts },
  );
  return completionOf(data);
}

/** Records `work` as done on `date`, all of it or none, in the order given, and answers the activities in that order. */
export async function recordDraftActivities(
  { source, review }: ReviewedDraft,
  { work, date }: { readonly work: readonly WorkToRecord[]; readonly date: string },
  requestId: string,
): Promise<Activity[]> {
  const data = await call(
    'record_garden_activities',
    {
      p_garden_id: source.garden.id,
      p_draft_id: source.draftId,
      p_version: source.version,
      p_time_zone: browserTimeZone(),
      p_seen_record_id: review.baseId,
      p_seen_record_version: review.baseVersion,
      p_request_id: requestId,
      p_work: work,
      p_completed_date: date,
      p_confirmed: true,
    },
    { texts: activityTexts },
  );
  return rowsOf(data).map(plannedActivityFromRow);
}

/** Adds work without a draft; the request's id becomes the activity's. */
export async function addActivity(
  { details: { gardenId, ...work }, done, photoPaths }: AddedWork,
  requestId: string,
): Promise<Activity> {
  const data = await call(
    'add_garden_activity',
    {
      p_garden_id: gardenId,
      p_request_id: requestId,
      p_time_zone: browserTimeZone(),
      p_activity: work,
      p_done: done,
      p_photo_paths: photoPaths ?? [],
    },
    { oneRow: true, texts: activityTexts },
  );
  return plannedActivityFromRow(rowOf(data));
}

export async function unplanDraftActivity(source: DraftSource, current: Activity): Promise<void> {
  await call(
    'unplan_garden_activity',
    {
      p_garden_id: source.garden.id,
      p_draft_id: source.draftId,
      p_draft_version: source.version,
      p_activity_id: current.id,
      p_activity_version: current.version,
    },
    { texts: activityTexts },
  );
}

// One database function revises and cancels: `p_cancel` says which.
async function reviseOrCancel(
  current: Activity,
  details: ActivityDetails,
  { requestId, cancel }: { requestId: string; cancel: boolean },
): Promise<Activity> {
  const data = await call(
    'revise_garden_activity',
    {
      p_garden_id: current.gardenId,
      p_activity_id: current.id,
      p_expected_version: current.version,
      p_request_id: requestId,
      p_planned_date: details.plannedDate,
      p_title: details.title,
      p_notes: details.notes,
      p_work_recap: details.workRecap ?? '',
      p_work_items: details.workItems ?? [],
      p_cancel: cancel,
    },
    { oneRow: true, texts: activityTexts },
  );
  return plannedActivityFromRow(rowOf(data));
}

// The answer of completing or recording: the activity, and the record row it made. None when the
// work made none, or when a retry of the same request is answered after the record was deleted.
function completionOf(data: unknown): Completion {
  const answer = rowOf(data);
  const record = answer.record == null ? undefined : rowOf(answer.record);
  return {
    activity: plannedActivityFromRow(rowOf(answer.activity)),
    record: record === undefined || record.deleted_at != null ? null : recordWithSceneFromRow(record),
  };
}

function plannedActivityFromRow(row: DatabaseRow): Activity {
  const activityChanges =
    row.activity_changes == null ? undefined : checked(row, 'activity_changes', validActivityChanges);
  return {
    ...activityFromRow(row),
    plannedSnapshot: row.planned_snapshot == null ? undefined : checked(row, 'planned_snapshot', validDocumentShape),
    activityChanges,
    transplantBatch: activityChanges?.find((change) => change.transplantBatch)?.transplantBatch,
    completedTransplantPositions:
      row.completed_transplant_positions == null
        ? undefined
        : checked(row, 'completed_transplant_positions', isTextList),
    completedTransplantSeedbedCount: optionalInteger(row, 'completed_transplant_seedbed_count'),
    sowingBatchId: optionalText(row, 'sowing_batch_id'),
    ...draftSourceFromRow(row),
  };
}
