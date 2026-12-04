import { getSupabaseClient } from '../../shared/supabase/client';
import { GardenStorageError } from '../gardens/gardenErrors';
import type { GardenDocument } from '../gardens/gardenDocument';
import { validateGarden } from '../gardens/gardenDocument';
import { parseHistorySnapshot } from '../history/historyRepository';
import { taskFromRow, loadWork } from '../work-calendar/taskRepository';
import type { GardenDraft, GardenDraftSummary, DraftSource, PlannedTask } from './gardenTimeline';
import type { TaskDetails } from '../work-calendar/workModel';
import type { GardenEventDetails } from '../history/gardenHistory';
import { isSeedbedPlanType, seedbedPlanLines } from '../seedbed/recordedSeedbed';
import type { SeedbedActual, SeedbedPlanLine } from '../seedbed/recordedSeedbed';

type Row = Record<string, unknown>;
export function timelineError(problem: unknown): GardenStorageError {
  if (problem instanceof GardenStorageError) return problem;
  if (problem instanceof Error && !('code' in problem)) return new GardenStorageError(problem.message);
  const code = problem && typeof problem === 'object' && 'code' in problem ? String(problem.code) : '';
  if (code === 'P4501') return new GardenStorageError('This change exceeds the recorded seedbed balance on that date or a later date.', false, 'seedbed.balanceExceeded');
  if (code === 'P4502') return new GardenStorageError('Review the seedbed quantities before saving.', false, 'seedbed.checkQuantities');
  if (code === '40001') return new GardenStorageError('This version changed. Reload it and review your changes before trying again.', true, 'timeline.conflict');
  if (['42501','P0002'].includes(code)) return new GardenStorageError('This garden version is unavailable, or your access was removed.', false, 'timeline.denied');
  if (['42P01','42703','PGRST202','PGRST204','PGRST205'].includes(code)) return new GardenStorageError('Garden draft storage is unavailable. Refresh after the database update.', false, 'timeline.unavailable');
  if (code === 'P0001') return new GardenStorageError('This bed conflicts with the recorded garden. Review its position and size before recording completion.', false, 'history.bedConflict');
  if (['22023','23514','22003','22P02'].includes(code)) return new GardenStorageError('Check the draft, date, title and planting settings.', false, 'timeline.invalid');
  return new GardenStorageError('The garden version could not be loaded or saved. Your edits are still here. Check your connection and retry.', false, 'timeline.connection');
}
const summary = (row: Row): GardenDraftSummary => ({
  id: String(row.id), gardenId: String(row.garden_id), title: String(row.title), version: Number(row.version),
  createdAt: String(row.created_at), updatedAt: String(row.updated_at), createdBy: typeof row.created_by === 'string' ? row.created_by : undefined,
});
const draft = (row: Row): GardenDraft => ({ ...summary(row), document: row.document as GardenDocument });
const task = (row: Row): PlannedTask => ({ ...taskFromRow(row), hasSnapshot: row.planned_snapshot != null, plannedSnapshot: (row.planned_snapshot ?? undefined) as GardenDocument | undefined,
  seedbedPlan: (row.seedbed_plan ?? undefined) as SeedbedPlanLine[] | undefined,
  sourceDraftId: row.source_draft_id ? String(row.source_draft_id) : undefined, plannedSourceVersion: row.planned_source_version ? Number(row.planned_source_version) : undefined,
  plannedSourceKind: row.planned_source_kind as PlannedTask['plannedSourceKind'] });

export async function listDrafts(gardenId: string): Promise<GardenDraftSummary[]> {
  const client = getSupabaseClient();
  const labelsRequest = client.rpc('list_garden_draft_creators', { p_garden_id: gardenId });
  const rows: GardenDraftSummary[] = [];
  for (let offset = 0; ; offset += 200) {
    const { data, error } = await client.from('garden_drafts').select('id,garden_id,title,version,created_at,updated_at,created_by').eq('garden_id', gardenId).order('created_at').order('id').range(offset, offset + 199);
    if (error) throw timelineError(error);
    rows.push(...(data as Row[]).map(summary));
    if (data.length < 200) break;
  }
  const { data } = await labelsRequest;
  const labels = new Map((data as { user_id: string; display_label: string | null }[] | null ?? [])
    .map(row => [row.user_id, row.display_label ?? undefined]));
  return rows.map(row => ({ ...row, creatorLabel: row.createdBy ? labels.get(row.createdBy) : undefined }));
}
export async function loadDraft(id: string): Promise<GardenDraft> {
  const { data, error } = await getSupabaseClient().from('garden_drafts').select('id,garden_id,title,version,created_at,updated_at,created_by,document').eq('id',id).maybeSingle();
  if (error || !data) throw timelineError(error ?? {code:'42501'});
  return draft(data as Row);
}
export async function saveDraft(gardenId: string, id: string, currentVersion: number | undefined, title: string, document: GardenDocument, requestId: string): Promise<GardenDraft> {
  const problem = validateGarden(document); if (problem) throw new GardenStorageError(problem);
  const { data, error } = await getSupabaseClient().rpc('save_garden_draft', { p_garden_id:gardenId,p_draft_id:id,p_expected_version:currentVersion??null,p_request_id:requestId,p_title:title,p_document:document }).single();
  if (error) throw timelineError(error); return draft(data as Row);
}
export async function removeDraft(current: GardenDraftSummary) {
  const { error } = await getSupabaseClient().rpc('delete_garden_draft',{p_garden_id:current.gardenId,p_draft_id:current.id,p_expected_version:current.version});
  if (error) throw timelineError(error);
}
export async function loadPlannedTask(id: string): Promise<PlannedTask> {
  const { data, error } = await getSupabaseClient().from('garden_tasks').select('id,garden_id,task_order,bed_id,bed_name,activity_type,planned_date,title,notes,status,version,completed_date,completed_notes,completion_event_id,work_recap,work_items,planned_snapshot,source_draft_id,planned_source_kind,planned_source_version').eq('id',id).maybeSingle();
  if (error || !data) throw timelineError(error ?? {code:'42501'});
  const selected = task(data as Row);
  if (isSeedbedPlanType(selected.activityType)) {
    const plan = await getSupabaseClient().from('garden_tasks').select('seedbed_plan').eq('id',id).eq('version',selected.version).maybeSingle();
    if (plan.error || !plan.data) throw timelineError(plan.error ?? { code: '40001' });
    selected.seedbedPlan = plan.data.seedbed_plan as SeedbedPlanLine[];
  }
  return selected;
}
export async function loadTimelineWork(ids: string[]) {
  const base = await loadWork(ids);
  if (!ids.length) return { ...base, tasks:[] as PlannedTask[] };
  const metadata: Row[] = [];
  for (let offset = 0; ; offset += 200) {
    const { data, error } = await getSupabaseClient().from('garden_task_drafts').select('id,has_snapshot,source_draft_id,planned_source_kind,planned_source_version').in('garden_id',ids).order('id').range(offset,offset+199);
    if (error) throw timelineError(error); metadata.push(...data as Row[]); if (data.length < 200) break;
  }
  const byId = new Map(metadata.map(row=>[String(row.id),row]));
  return { ...base, tasks:base.tasks.map(value=>{const row=byId.get(value.id);return { ...value,hasSnapshot:!!row?.has_snapshot,sourceDraftId:row?.source_draft_id?String(row.source_draft_id):undefined,plannedSourceVersion:row?.planned_source_version?Number(row.planned_source_version):undefined,plannedSourceKind:row?.planned_source_kind as PlannedTask['plannedSourceKind'] };}) };
}
export async function planDraft(source: DraftSource, details: TaskDetails, current: PlannedTask | undefined, id: string, requestId: string): Promise<PlannedTask> {
  const type = details.activityType;
  const bedId = type === 'seedbed_sowing' ? '' : details.bedId;
  const seedbed = isSeedbedPlanType(type) ? seedbedPlanLines(source.garden, type, bedId) : undefined;
  const { data, error } = await getSupabaseClient().rpc(seedbed ? 'plan_garden_seedbed_task' : 'plan_garden_draft', {
    p_garden_id:details.gardenId,p_draft_id:source.draftId??null,p_draft_version:source.version,p_task_id:id,p_expected_version:current?.version??null,p_request_id:requestId,
    p_bed_id:bedId||null,p_activity_type:type,p_planned_date:details.plannedDate,p_title:details.title,p_notes:details.notes,
    p_work_recap:details.workRecap??'',p_work_items:details.workItems??[], ...(seedbed ? { p_seedbed_plan: seedbed } : {}),
  }).single();
  if (error) throw timelineError(error); return task(data as Row);
}
export async function revisePlan(current: PlannedTask, details: TaskDetails, requestId: string, cancel=false): Promise<PlannedTask> {
  const { data, error } = await getSupabaseClient().rpc('revise_garden_draft_task',{p_garden_id:current.gardenId,p_task_id:current.id,p_expected_version:current.version,p_request_id:requestId,p_planned_date:details.plannedDate,p_title:details.title,p_notes:details.notes,p_activity_type:details.activityType,p_work_recap:details.workRecap??'',p_work_items:details.workItems??[],p_cancel:cancel}).single();
  if(error)throw timelineError(error);return task(data as Row);
}
export async function completePlan(current: PlannedTask, details: GardenEventDetails, requestId: string, actual?: SeedbedActual[]): Promise<PlannedTask> {
  const seedbed = isSeedbedPlanType(current.activityType);
  const { data, error } = await getSupabaseClient().rpc(seedbed ? 'complete_garden_seedbed_task' : 'complete_garden_draft_task', {
    p_garden_id:current.gardenId,p_task_id:current.id,p_expected_version:current.version,p_request_id:requestId,
    p_completed_date:details.date,p_notes:details.notes,p_confirmed:true, ...(seedbed ? { p_actual: actual ?? [] } : {}),
  }).single();
  if(error)throw timelineError(error);return task(data as Row);
}
export async function recordDraft(source: DraftSource, details: GardenEventDetails, bedId: string, id: string, requestId: string) {
  const { data,error }=await getSupabaseClient().rpc('record_garden_draft',{p_garden_id:source.garden.id,p_draft_id:source.draftId??null,p_draft_version:source.version,p_event_id:id,p_request_id:requestId,p_date:details.date,p_title:details.title,p_notes:details.notes,p_bed_id:bedId||null}).single();
  if(error)throw timelineError(error);return parseHistorySnapshot(data);
}
