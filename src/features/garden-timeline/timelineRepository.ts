import type { ActivityReview, ScheduleRow } from '@/domain/activities/draftActivityPlan';
import type { GardenDraft, GardenDraftSummary, DraftSource, PlannedTask } from '@/domain/activities/gardenTimeline';
import type { TransplantBatch } from '@/domain/activities/transplantPositions';
import type { TaskDetails } from '@/domain/activities/workModel';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { validateGarden } from '@/domain/gardens/gardenDocument';
import type { GardenEventDetails, GardenEventSnapshot } from '@/domain/records/gardenHistory';
import type { PlantOutcomeInput } from '@/domain/records/plantOutcomes';
import { isSeedbedPlanType } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedActual } from '@/domain/seedbed/recordedSeedbed';
import { parseHistorySnapshot } from '@/features/history/historyRepository';
import { taskFromRow, loadWork } from '@/features/work-calendar/taskRepository';
import { GardenStorageError } from '@/shared/errors/gardenErrors';
import { getSupabaseClient } from '@/shared/supabase/client';

type Row = Record<string, unknown>;
export function timelineError(problem: unknown): GardenStorageError {
  if (problem instanceof GardenStorageError) return problem;
  if (problem instanceof Error && !('code' in problem)) return new GardenStorageError(problem.message);
  const code = problem && typeof problem === 'object' && 'code' in problem ? String(problem.code) : '';
  if (code === 'P4510')
    return new GardenStorageError(
      'The affected area changed or still needs preparation.',
      false,
      'timeline.activityPrerequisite',
    );
  if (code === 'P4511')
    return new GardenStorageError('Review the affected layout changes together.', false, 'timeline.activityGeometry');
  if (code === 'P4512')
    return new GardenStorageError('A newer garden layout is already recorded.', false, 'timeline.activityBackdated');
  if (code === 'P4513')
    return new GardenStorageError('This work already has a pending activity.', false, 'timeline.activityPlanned');
  if (code === 'P4514')
    return new GardenStorageError('This draft version has been recorded.', false, 'timeline.draftVersionRecorded');
  if (code === 'P4515')
    return new GardenStorageError('Record the linked sowing before the cut.', false, 'greenManure.waitForSowing');
  if (code === 'P4516')
    return new GardenStorageError(
      'Cancel or unplan the linked cutting activity first.',
      false,
      'greenManure.removeCutFirst',
    );
  if (code === 'P4517')
    return new GardenStorageError('Make room for another mulch layer.', false, 'greenManure.layerLimit');
  if (code === 'P4518')
    return new GardenStorageError(
      'The linked green manure or sowing record has changed.',
      false,
      'greenManure.cutUnavailable',
    );
  if (code === 'P4519')
    return new GardenStorageError(
      'Choose a cutting date on or after the sowing date.',
      false,
      'greenManure.cutDateOrder',
    );
  if (code === 'P4521')
    return new GardenStorageError('The scheduled footprint has changed.', false, 'ground.footprintChanged');
  if (code === 'P4522')
    return new GardenStorageError(
      'Choose today or an earlier date to record this draft.',
      false,
      'timeline.recordFutureDate',
    );
  if (code === 'P4523')
    return new GardenStorageError(
      'Complete the draft activities before closing.',
      false,
      'workspace.draftClosePending',
    );
  if (code === 'P4524')
    return new GardenStorageError('Reopen this draft before using it.', false, 'workspace.draftReopenRequired');
  if (code === 'P4525')
    return new GardenStorageError(
      'Review the transplant positions for this activity.',
      false,
      'timeline.invalidTransplantPositions',
    );
  if (code === 'P4526')
    return new GardenStorageError(
      'Edit the transplant already scheduled for this date.',
      false,
      'timeline.transplantDateAlreadyScheduled',
    );
  if (code === 'P4501')
    return new GardenStorageError(
      'This change exceeds the recorded seedbed balance on that date or a later date.',
      false,
      'seedbed.balanceExceeded',
    );
  if (code === 'P4502')
    return new GardenStorageError('Review the seedbed quantities before saving.', false, 'seedbed.checkQuantities');
  if (code === '40001')
    return new GardenStorageError(
      'This version changed. Reload it and review your changes before trying again.',
      true,
      'timeline.conflict',
    );
  if (['42501', 'P0002'].includes(code))
    return new GardenStorageError(
      'This garden version is unavailable, or your access was removed.',
      false,
      'timeline.denied',
    );
  if (code === 'P0001')
    return new GardenStorageError(
      'This bed conflicts with the recorded garden. Review its position and size before recording completion.',
      false,
      'history.bedConflict',
    );
  if (['22023', '23514', '22003', '22P02'].includes(code))
    return new GardenStorageError('Check the draft, date, title and planting settings.', false, 'timeline.invalid');
  return new GardenStorageError(
    'The garden version could not be loaded or saved. Your edits are still here. Check your connection and retry.',
    false,
    'timeline.connection',
  );
}
const summary = (row: Row): GardenDraftSummary => ({
  id: String(row.id),
  gardenId: String(row.garden_id),
  title: String(row.title),
  version: Number(row.version),
  createdAt: String(row.created_at),
  updatedAt: String(row.updated_at),
  createdBy: typeof row.created_by === 'string' ? row.created_by : undefined,
  closedAt: typeof row.closed_at === 'string' ? row.closed_at : undefined,
});
const draftColumns = 'id,garden_id,title,version,created_at,updated_at,created_by,closed_at';
// Everything a planned or completed activity needs to be opened, revised or completed.
const activityColumns =
  'id,garden_id,activity_order,bed_id,bed_name,area_id,area_number,activity_type,planned_date,title,notes,status,version,completed_date,completed_notes,completion_record_id,work_recap,work_items,planned_snapshot,activity_changes,source_draft_id,source_draft_version,seedbed_plan,sowing_batch_id,green_manure_sowing,green_manure_cut,ground_work,actual_product_amount,completed_transplant_positions,completed_transplant_seedbed_count';
const draft = (row: Row): GardenDraft => ({ ...summary(row), document: row.document as GardenDocument });
const task = (row: Row): PlannedTask => ({
  ...taskFromRow(row),
  plannedSnapshot: (row.planned_snapshot ?? undefined) as GardenDocument | undefined,
  activityChanges: (row.activity_changes ?? undefined) as PlannedTask['activityChanges'],
  transplantBatch: (row.activity_changes as PlannedTask['activityChanges'])?.find((change) => change.transplantBatch)
    ?.transplantBatch,
  completedTransplantPositions: (row.completed_transplant_positions ?? undefined) as string[] | undefined,
  completedTransplantSeedbedCount: (row.completed_transplant_seedbed_count ?? undefined) as number | undefined,
  sowingBatchId: (row.sowing_batch_id ?? undefined) as string | undefined,
  groundWork: (row.ground_work ?? undefined) as PlannedTask['groundWork'],
  actualProductAmount: row.actual_product_amount == null ? undefined : Number(row.actual_product_amount),
  sourceDraftId: row.source_draft_id ? String(row.source_draft_id) : undefined,
  plannedSourceVersion: row.source_draft_version ? Number(row.source_draft_version) : undefined,
});

export async function listDrafts(gardenId: string): Promise<GardenDraftSummary[]> {
  const client = getSupabaseClient();
  const labelsRequest = client.rpc('list_garden_draft_creators', { p_garden_id: gardenId });
  const rows: GardenDraftSummary[] = [];
  for (let offset = 0; ; offset += 200) {
    const { data, error } = await client
      .from('garden_drafts')
      .select(draftColumns)
      .eq('garden_id', gardenId)
      .order('created_at')
      .order('id')
      .range(offset, offset + 199);
    if (error) throw timelineError(error);
    rows.push(...(data as unknown as Row[]).map(summary));
    if (data.length < 200) break;
  }
  const { data } = await labelsRequest;
  const labels = new Map(
    ((data as { user_id: string; display_label: string | null }[] | null) ?? []).map((row) => [
      row.user_id,
      row.display_label ?? undefined,
    ]),
  );
  return rows.map((row) => ({ ...row, creatorLabel: row.createdBy ? labels.get(row.createdBy) : undefined }));
}
export async function loadDraft(id: string): Promise<GardenDraft> {
  const { data, error } = await getSupabaseClient()
    .from('garden_drafts')
    .select(`${draftColumns},document`)
    .eq('id', id)
    .maybeSingle();
  if (error || !data) throw timelineError(error ?? { code: '42501' });
  return draft(data);
}
export async function saveDraft(
  gardenId: string,
  id: string,
  currentVersion: number | undefined,
  title: string,
  document: GardenDocument,
  requestId: string,
): Promise<GardenDraft> {
  const problem = validateGarden(document);
  if (problem) throw new GardenStorageError(problem);
  const { data, error } = await getSupabaseClient()
    .rpc('save_garden_draft', {
      p_garden_id: gardenId,
      p_draft_id: id,
      p_expected_version: currentVersion ?? null,
      p_request_id: requestId,
      p_title: title,
      p_document: document,
    })
    .single();
  if (error) throw timelineError(error);
  return draft(data as Row);
}
export async function removeDraft(current: GardenDraftSummary) {
  const { error } = await getSupabaseClient().rpc('delete_garden_draft', {
    p_garden_id: current.gardenId,
    p_draft_id: current.id,
    p_expected_version: current.version,
  });
  if (error) throw timelineError(error);
}
export async function setDraftClosed(current: GardenDraftSummary, closed: boolean): Promise<GardenDraftSummary> {
  const { data, error } = await getSupabaseClient()
    .rpc('set_garden_draft_closed', {
      p_garden_id: current.gardenId,
      p_draft_id: current.id,
      p_expected_updated_at: current.updatedAt,
      p_closed: closed,
    })
    .single();
  if (error) throw timelineError(error);
  return summary(data as Row);
}
export async function loadPlannedTask(id: string): Promise<PlannedTask> {
  const client = getSupabaseClient();
  const { data, error } = await client.from('garden_activities').select(activityColumns).eq('id', id).maybeSingle();
  if (error || !data) throw timelineError(error ?? { code: '42501' });
  const selected = task(data);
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
export async function loadTimelineWork(ids: string[]) {
  const base = await loadWork(ids);
  if (!ids.length) return { ...base, tasks: [] as PlannedTask[] };
  const metadata: Row[] = [];
  for (let offset = 0; ; offset += 200) {
    const { data, error } = await getSupabaseClient()
      .from('garden_activities')
      .select('id,source_draft_id,source_draft_version,completed_transplant_count')
      .in('garden_id', ids)
      .order('id')
      .range(offset, offset + 199);
    if (error) throw timelineError(error);
    metadata.push(...(data as unknown as Row[]));
    if (data.length < 200) break;
  }
  const byId = new Map(metadata.map((row) => [String(row.id), row]));
  return {
    ...base,
    tasks: base.tasks.map((value) => {
      const row = byId.get(value.id);
      return {
        ...value,
        sourceDraftId: row?.source_draft_id ? String(row.source_draft_id) : undefined,
        plannedSourceVersion: row?.source_draft_version ? Number(row.source_draft_version) : undefined,
        completedTransplantCount:
          typeof row?.completed_transplant_count === 'number' ? row.completed_transplant_count : undefined,
      };
    }),
  };
}

export async function recordPlantOutcome(
  layout: GardenEventSnapshot,
  bedId: string,
  outcome: PlantOutcomeInput,
  requestId: string,
  title: string,
) {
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
  if (error?.code === '22023')
    throw new GardenStorageError(
      'Review the occupied plant positions and harvest weight before saving.',
      false,
      'plants.outcomeInvalid',
    );
  if (error) throw timelineError(error);
  return parseHistorySnapshot(data);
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
) {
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
  actual?: SeedbedActual[],
  actualProductAmount?: number,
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
export async function recordDraft(
  source: DraftSource,
  details: GardenEventDetails,
  bedId: string,
  id: string,
  requestId: string,
) {
  const { data, error } = await getSupabaseClient()
    .rpc('record_garden_draft', {
      p_garden_id: source.garden.id,
      p_draft_id: source.draftId ?? null,
      p_draft_version: source.version,
      p_record_id: id,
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

export async function isDraftVersionRecorded(source: DraftSource) {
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
  source: DraftSource,
  today: string,
  review: ActivityReview,
  activities: ScheduleRow[],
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
  return (data as Row[]).map(task);
}

export async function recordDraftActivity(
  source: DraftSource,
  today: string,
  review: ActivityReview,
  row: ScheduleRow,
  details: GardenEventDetails,
  requestId: string,
  actual?: SeedbedActual[],
) {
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

export async function unplanDraftActivity(source: DraftSource, current: PlannedTask) {
  const { error } = await getSupabaseClient().rpc('unplan_garden_activity', {
    p_garden_id: source.garden.id,
    p_draft_id: source.draftId,
    p_draft_version: source.version,
    p_activity_id: current.id,
    p_activity_version: current.version,
  });
  if (error) throw timelineError(error);
}
