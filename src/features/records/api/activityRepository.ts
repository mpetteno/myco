/*
 * Reads planned and completed activities, and calls the database functions that review, schedule,
 * revise, unplan, complete and record a draft's activities. See docs/database.md, "Functions the app calls".
 */

import type { ActivityReview, ScheduleRow } from '@/domain/activities/draftActivityPlan';
import type { DraftSource, PlannedTask } from '@/domain/activities/gardenTimeline';
import type { TransplantBatch } from '@/domain/activities/transplantPositions';
import type { WorkEvent, TaskDetails } from '@/domain/activities/workModel';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { GardenEventDetails } from '@/domain/records/gardenHistory';
import { isSeedbedPlanType } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedActual } from '@/domain/seedbed/recordedSeedbed';
import { activityFromRow, loadWork } from '@/features/records/api/taskRepository';
import { getSupabaseClient } from '@/shared/supabase/client';
import { readOne } from '@/shared/supabase/database';
import { readAll } from '@/shared/supabase/paging';
import { browserTimeZone } from '@/shared/supabase/timeZone';
import type { Mutable } from '@/shared/types/mutable';

import type { Row } from './recordingRepository';
import { timelineError, timelineTexts } from './timelineErrors';

/** What a completed activity actually used: seedbed counts, or an amount of product. */
export type ActualResult = { readonly actual?: readonly SeedbedActual[] };

/** A draft version and the review of its activities that the person saw on a given day. */
export type ReviewedDraft = { readonly source: DraftSource; readonly review: ActivityReview };

// What completing or recording work answers. The record is read in Stage 6.
type Completion = { activity: Row; record: Row | null };

/** One activity of a reviewed draft, recorded as done. */
export type ActivityRecord = {
  readonly row: ScheduleRow;
  readonly details: GardenEventDetails;
  readonly actual?: readonly SeedbedActual[];
};

// Everything a planned or completed activity needs to be opened, revised or completed.
const activityColumns =
  'id,garden_id,activity_order,bed_id,bed_name,area_id,area_number,activity_type,planned_date,title,notes,status,version,completed_date,completed_notes,completion_record_id,work_recap,work_items,planned_snapshot,activity_changes,source_draft_id,source_draft_version,seedbed_plan,sowing_batch_id,green_manure_sowing,green_manure_cut,completed_transplant_positions,completed_transplant_seedbed_count';

export async function loadActivity(id: string): Promise<PlannedTask> {
  const client = getSupabaseClient();
  const row = await readOne(
    client.from('garden_activities').select(activityColumns).eq('id', id).maybeSingle(),
    // An activity that is not there reads as one the person may not see.
    { ...timelineTexts, gone: 'timeline.denied' },
  );
  const selected: Mutable<PlannedTask> = plannedActivityFromRow(row);
  if (selected.greenManureCut && selected.status === 'planned') {
    const sowing = await client
      .from('garden_activities')
      .select('planned_date,completed_date')
      .eq('id', selected.greenManureCut.sowingId)
      .maybeSingle();
    if (sowing.error) throw timelineError(sowing.error);
    selected.greenManureSownOn = sowing.data?.completed_date ?? sowing.data?.planned_date;
  }
  return selected;
}

export async function loadGardensWork(
  gardenIds: readonly string[],
): Promise<{ events: readonly WorkEvent[]; tasks: readonly PlannedTask[] }> {
  const base = await loadWork(gardenIds);
  if (!gardenIds.length) return { ...base, tasks: [] as readonly PlannedTask[] };
  const client = getSupabaseClient();
  const { data, error } = await readAll((from, to) =>
    client
      .from('garden_activities')
      .select('id,source_draft_id,source_draft_version,completed_transplant_count')
      .in('garden_id', gardenIds)
      .order('id')
      .range(from, to),
  );
  if (error) throw timelineError(error);
  const extraColumns = data as unknown as readonly Row[];
  const byId = new Map(extraColumns.map((row) => [String(row.id), row]));
  return {
    ...base,
    tasks: base.tasks.map((activity) => {
      const row = byId.get(activity.id);
      return {
        ...activity,
        sourceDraftId: draftIdOf(row?.source_draft_id),
        plannedSourceVersion: row?.source_draft_version ? Number(row.source_draft_version) : undefined,
        completedTransplantCount:
          typeof row?.completed_transplant_count === 'number' ? row.completed_transplant_count : undefined,
      };
    }),
  };
}

export const reviseActivity = (current: PlannedTask, details: TaskDetails, requestId: string): Promise<PlannedTask> =>
  reviseOrCancel(current, details, { requestId, cancel: false });

/** Cancels a planned activity. The details are saved with it, as the person left them in the dialog. */
export const cancelActivity = (current: PlannedTask, details: TaskDetails, requestId: string): Promise<PlannedTask> =>
  reviseOrCancel(current, details, { requestId, cancel: true });

export async function reviseTransplantBatch(
  current: PlannedTask,
  batch: TransplantBatch,
  date: string,
  requestId: string,
): Promise<PlannedTask> {
  const { data, error } = await getSupabaseClient()
    .rpc('revise_garden_transplant', {
      p_garden_id: current.gardenId,
      p_activity_id: current.id,
      p_expected_version: current.version,
      p_request_id: requestId,
      p_planned_date: date,
      p_batch: batch,
    })
    .single();
  if (error) throw timelineError(error);
  return plannedActivityFromRow(data as Row);
}

export async function completeActivity(
  current: PlannedTask,
  details: GardenEventDetails,
  requestId: string,
  { actual }: ActualResult = {},
): Promise<PlannedTask> {
  // The server knows the kind of activity; the actual result is seedbed counts, or nothing.
  const seedbed = isSeedbedPlanType(current.activityType);
  const { data, error } = await getSupabaseClient().rpc('complete_garden_activity', {
    p_garden_id: current.gardenId,
    p_activity_id: current.id,
    p_expected_version: current.version,
    p_request_id: requestId,
    p_completed_date: details.date,
    p_time_zone: browserTimeZone(),
    p_notes: details.notes,
    p_confirmed: true,
    p_actual: seedbed ? (actual ?? []) : null,
  });
  if (error) throw timelineError(error);
  return plannedActivityFromRow((data as Completion).activity);
}

/** The draft against the garden as recorded up to today in the browser's time zone. */
export async function reviewDraftActivities(source: DraftSource): Promise<ActivityReview> {
  const { data, error } = await getSupabaseClient().rpc('review_garden_draft', {
    p_garden_id: source.garden.id,
    p_draft_id: source.draftId,
    p_version: source.version,
    p_time_zone: browserTimeZone(),
  });
  if (error) throw timelineError(error);
  return data as ActivityReview;
}

export async function scheduleDraftActivities(
  { source, review }: ReviewedDraft,
  activities: readonly ScheduleRow[],
  requestId: string,
): Promise<PlannedTask[]> {
  const { data, error } = await getSupabaseClient().rpc('schedule_garden_activities', {
    p_garden_id: source.garden.id,
    p_draft_id: source.draftId,
    p_version: source.version,
    p_time_zone: browserTimeZone(),
    p_seen_record_id: review.baseId,
    p_seen_record_version: review.baseVersion,
    p_request_id: requestId,
    p_activities: activities,
  });
  if (error) throw timelineError(error);
  return (data as readonly Row[]).map(plannedActivityFromRow);
}

export async function recordDraftActivity(
  { source, review }: ReviewedDraft,
  { row, details, actual }: ActivityRecord,
  requestId: string,
): Promise<PlannedTask> {
  const { data, error } = await getSupabaseClient().rpc('record_garden_activity', {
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
  });
  if (error) throw timelineError(error);
  return plannedActivityFromRow((data as Completion).activity);
}

export async function unplanDraftActivity(source: DraftSource, current: PlannedTask): Promise<void> {
  const { error } = await getSupabaseClient().rpc('unplan_garden_activity', {
    p_garden_id: source.garden.id,
    p_draft_id: source.draftId,
    p_draft_version: source.version,
    p_activity_id: current.id,
    p_activity_version: current.version,
  });
  if (error) throw timelineError(error);
}

// One database function revises and cancels: `p_cancel` says which.
async function reviseOrCancel(
  current: PlannedTask,
  details: TaskDetails,
  { requestId, cancel }: { requestId: string; cancel: boolean },
): Promise<PlannedTask> {
  const { data, error } = await getSupabaseClient()
    .rpc('revise_garden_activity', {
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
    })
    .single();
  if (error) throw timelineError(error);
  return plannedActivityFromRow(data as Row);
}

const plannedActivityFromRow = (row: Row): PlannedTask => ({
  ...activityFromRow(row),
  plannedSnapshot: (row.planned_snapshot ?? undefined) as GardenDocument | undefined,
  activityChanges: (row.activity_changes ?? undefined) as PlannedTask['activityChanges'],
  transplantBatch: (row.activity_changes as PlannedTask['activityChanges'])?.find((change) => change.transplantBatch)
    ?.transplantBatch,
  completedTransplantPositions: (row.completed_transplant_positions ?? undefined) as readonly string[] | undefined,
  completedTransplantSeedbedCount: (row.completed_transplant_seedbed_count ?? undefined) as number | undefined,
  sowingBatchId: (row.sowing_batch_id ?? undefined) as string | undefined,
  sourceDraftId: draftIdOf(row.source_draft_id),
  plannedSourceVersion: row.source_draft_version ? Number(row.source_draft_version) : undefined,
});

// The draft an activity came from: a uuid, or null once that draft is deleted.
function draftIdOf(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}
