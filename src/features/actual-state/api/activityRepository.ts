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
import { taskFromRow, loadWork } from '@/features/calendar/api/taskRepository';
import { getSupabaseClient } from '@/shared/supabase/client';
import { errorCodes } from '@/shared/supabase/errorCodes';
import { READ_PAGE_SIZE } from '@/shared/supabase/paging';
import type { Mutable } from '@/shared/types/mutable';

import { timelineError } from './timelineErrors';
import { type Row, isDraftVersionRecorded } from './timelineRepository';

/** What a completed activity actually used: seedbed counts, or an amount of product. */
export type ActualResult = { readonly actual?: readonly SeedbedActual[]; readonly actualProductAmount?: number };

/** A draft version and the review of its activities that the person saw on a given day. */
export type ReviewedDraft = { readonly source: DraftSource; readonly today: string; readonly review: ActivityReview };

/** One activity of a reviewed draft, recorded as done. */
export type ActivityRecord = {
  readonly row: ScheduleRow;
  readonly details: GardenEventDetails;
  readonly actual?: readonly SeedbedActual[];
};

// Everything a planned or completed activity needs to be opened, revised or completed.
const activityColumns =
  'id,garden_id,activity_order,bed_id,bed_name,area_id,area_number,activity_type,planned_date,title,notes,status,version,completed_date,completed_notes,completion_record_id,work_recap,work_items,planned_snapshot,activity_changes,source_draft_id,source_draft_version,seedbed_plan,sowing_batch_id,green_manure_sowing,green_manure_cut,ground_work,actual_product_amount,completed_transplant_positions,completed_transplant_seedbed_count';

export async function loadPlannedTask(id: string): Promise<PlannedTask> {
  const client = getSupabaseClient();
  const { data, error } = await client.from('garden_activities').select(activityColumns).eq('id', id).maybeSingle();
  if (error || !data) throw timelineError(error ?? { code: errorCodes.notAllowed });
  const selected: Mutable<PlannedTask> = task(data);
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

export async function loadTimelineWork(
  ids: readonly string[],
): Promise<{ events: readonly WorkEvent[]; tasks: readonly PlannedTask[] }> {
  const base = await loadWork(ids);
  if (!ids.length) return { ...base, tasks: [] as readonly PlannedTask[] };
  const metadata: Row[] = [];
  for (let offset = 0; ; offset += READ_PAGE_SIZE) {
    const { data, error } = await getSupabaseClient()
      .from('garden_activities')
      .select('id,source_draft_id,source_draft_version,completed_transplant_count')
      .in('garden_id', ids)
      .order('id')
      .range(offset, offset + READ_PAGE_SIZE - 1);
    if (error) throw timelineError(error);
    metadata.push(...(data as unknown as readonly Row[]));
    if (data.length < READ_PAGE_SIZE) break;
  }
  const byId = new Map(metadata.map((row) => [String(row.id), row]));
  return {
    ...base,
    tasks: base.tasks.map((value) => {
      const row = byId.get(value.id);
      return {
        ...value,
        sourceDraftId: draftIdOf(row?.source_draft_id),
        plannedSourceVersion: row?.source_draft_version ? Number(row.source_draft_version) : undefined,
        completedTransplantCount:
          typeof row?.completed_transplant_count === 'number' ? row.completed_transplant_count : undefined,
      };
    }),
  };
}

export async function revisePlan(
  current: PlannedTask,
  details: TaskDetails,
  requestId: string,
  cancel = false,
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
  return task(data as Row);
}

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
  return task(data as Row);
}

export async function completePlan(
  current: PlannedTask,
  details: GardenEventDetails,
  requestId: string,
  { actual, actualProductAmount }: ActualResult = {},
): Promise<PlannedTask> {
  // The server knows the kind of activity; the actual result is seedbed counts, a product amount, or nothing.
  const seedbed = isSeedbedPlanType(current.activityType);
  const { data, error } = await getSupabaseClient()
    .rpc('complete_garden_activity', {
      p_garden_id: current.gardenId,
      p_activity_id: current.id,
      p_expected_version: current.version,
      p_request_id: requestId,
      p_completed_date: details.date,
      p_notes: details.notes,
      p_confirmed: true,
      p_actual: seedbed ? (actual ?? []) : (actualProductAmount ?? null),
    })
    .single();
  if (error) throw timelineError(error);
  return task(data as Row);
}

export async function reviewDraftActivities(source: DraftSource, today: string): Promise<ActivityReview> {
  const [result, recorded] = await Promise.all([
    getSupabaseClient().rpc('review_garden_draft', {
      p_garden_id: source.garden.id,
      p_draft_id: source.draftId,
      p_version: source.version,
      p_today: today,
    }),
    isDraftVersionRecorded(source),
  ]);
  if (result.error) throw timelineError(result.error);
  return { ...(result.data as ActivityReview), recorded };
}

export async function scheduleDraftActivities(
  { source, today, review }: ReviewedDraft,
  activities: readonly ScheduleRow[],
  requestId: string,
): Promise<PlannedTask[]> {
  const { data, error } = await getSupabaseClient().rpc('schedule_garden_activities', {
    p_garden_id: source.garden.id,
    p_draft_id: source.draftId,
    p_version: source.version,
    p_today: today,
    p_base_id: review.baseId,
    p_base_version: review.baseVersion,
    p_request_id: requestId,
    p_rows: activities,
  });
  if (error) throw timelineError(error);
  return (data as readonly Row[]).map(task);
}

export async function recordDraftActivity(
  { source, today, review }: ReviewedDraft,
  { row, details, actual }: ActivityRecord,
  requestId: string,
): Promise<PlannedTask> {
  const { data, error } = await getSupabaseClient()
    .rpc('record_garden_activity', {
      p_garden_id: source.garden.id,
      p_draft_id: source.draftId,
      p_version: source.version,
      p_today: today,
      p_base_id: review.baseId,
      p_base_version: review.baseVersion,
      p_request_id: requestId,
      p_row: row,
      p_completed_date: details.date,
      p_notes: details.notes,
      p_confirmed: true,
      p_actual: actual ?? null,
      p_time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    })
    .single();
  if (error) throw timelineError(error);
  return task(data as Row);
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

const task = (row: Row): PlannedTask => ({
  ...taskFromRow(row),
  plannedSnapshot: (row.planned_snapshot ?? undefined) as GardenDocument | undefined,
  activityChanges: (row.activity_changes ?? undefined) as PlannedTask['activityChanges'],
  transplantBatch: (row.activity_changes as PlannedTask['activityChanges'])?.find((change) => change.transplantBatch)
    ?.transplantBatch,
  completedTransplantPositions: (row.completed_transplant_positions ?? undefined) as readonly string[] | undefined,
  completedTransplantSeedbedCount: (row.completed_transplant_seedbed_count ?? undefined) as number | undefined,
  sowingBatchId: (row.sowing_batch_id ?? undefined) as string | undefined,
  groundWork: (row.ground_work ?? undefined) as PlannedTask['groundWork'],
  actualProductAmount: row.actual_product_amount == null ? undefined : Number(row.actual_product_amount),
  sourceDraftId: draftIdOf(row.source_draft_id),
  plannedSourceVersion: row.source_draft_version ? Number(row.source_draft_version) : undefined,
});

// The draft an activity came from: a uuid, or null once that draft is deleted.
function draftIdOf(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}
