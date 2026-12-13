import type { GardenTask, WorkEvent } from '@/domain/activities/workModel';
import { plantOutcomeFromRecord } from '@/domain/records/plantOutcomes';
import { historyError } from '@/features/actual-state/historyRepository';
import { GardenStorageError } from '@/shared/errors/gardenErrors';
import { getSupabaseClient } from '@/shared/supabase/client';

type Row = Record<string, unknown>;
const activityColumns =
  'id,garden_id,activity_order,bed_id,bed_name,activity_type,planned_date,title,notes,status,version,completed_date,completed_notes,completion_record_id,work_recap,work_items,area_id,area_number,activity_changes,seedbed_plan,green_manure_sowing,green_manure_cut';
const recordColumns =
  'id,garden_id,record_order,record_date,title,notes,recorded_at,actor_id,kind,bed_id,bed_name,planned_date,version,updated_at,deleted_at,layout_only,plant_outcome';
const optional = (value: unknown) => (value == null ? undefined : String(value));
export function taskFromRow(row: Row): GardenTask {
  return {
    id: String(row.id),
    gardenId: String(row.garden_id),
    order: Number(row.activity_order),
    bedId: String(row.bed_id ?? ''),
    bedName: optional(row.bed_name),
    ...(row.activity_changes != null
      ? {
          draftActivity: true,
          recordsLayout: (row.activity_changes as unknown[]).length > 0 || !!row.green_manure_cut,
          areaId: optional(row.area_id),
          areaNumber: row.area_number == null ? undefined : Number(row.area_number),
        }
      : {}),
    ...(row.green_manure_cut ? { greenManureCut: row.green_manure_cut as GardenTask['greenManureCut'] } : {}),
    ...(Array.isArray(row.seedbed_plan) ? { seedbedPlan: row.seedbed_plan as GardenTask['seedbedPlan'] } : {}),
    ...(row.green_manure_sowing === true ? { greenManureSowing: true } : {}),
    activityType: row.activity_type as GardenTask['activityType'],
    plannedDate: String(row.planned_date),
    title: String(row.title),
    notes: String(row.notes),
    ...(row.work_items !== undefined
      ? { workRecap: String(row.work_recap ?? ''), workItems: row.work_items as GardenTask['workItems'] }
      : {}),
    status: row.status as GardenTask['status'],
    version: Number(row.version),
    completedDate: optional(row.completed_date),
    completedNotes: optional(row.completed_notes),
    completionEventId: optional(row.completion_record_id),
  };
}
export function taskError(problem: unknown): GardenStorageError {
  if (problem instanceof GardenStorageError) return problem;
  const code = problem && typeof problem === 'object' && 'code' in problem ? problem.code : '';
  if (code === '40001')
    return new GardenStorageError(
      'This task or saved garden changed. Reload and review before trying again.',
      true,
      'calendar.conflict',
    );
  if (code === '22023' || code === '23514')
    return new GardenStorageError(
      'Check the date, title and activity, and choose a bed that still exists.',
      false,
      'calendar.invalid',
    );
  if (code === '42501' || code === 'P0002')
    return new GardenStorageError(
      'This task or garden is no longer available, or your access was removed.',
      false,
      'calendar.noAccess',
    );
  if (code === 'P0001') return historyError(problem);
  if (problem instanceof Error && !(problem instanceof TypeError)) return new GardenStorageError(problem.message);
  return new GardenStorageError(
    'Could not reach task storage. Check your connection and try again.',
    false,
    'calendar.connection',
  );
}
// Activities are the planned and completed work; records are the dated states of the garden.
export async function loadWork(gardenIds: string[]): Promise<{ tasks: GardenTask[]; events: WorkEvent[] }> {
  if (!gardenIds.length) return { tasks: [], events: [] };
  const client = getSupabaseClient();
  const access = await client.from('gardens').select('id').in('id', gardenIds);
  if (access.error) throw taskError(access.error);
  if (access.data.length !== new Set(gardenIds).size)
    throw new GardenStorageError(
      'A selected garden is no longer available. Refresh your gardens.',
      false,
      'calendar.gardenNoAccess',
    );
  async function pages(table: string, columns: string, order: string) {
    const result: Row[] = [];
    let cursor = 0;
    while (true) {
      const { data, error } = await client
        .from(table)
        .select(columns)
        .in('garden_id', gardenIds)
        .gt(order, cursor)
        .order(order)
        .limit(200);
      if (error) throw taskError(error);
      const rows = data as unknown as Row[];
      result.push(...rows);
      if (rows.length < 200) return result;
      cursor = Number(rows.at(-1)![order]);
    }
  }
  const [activities, records] = await Promise.all([
    pages('garden_activities', activityColumns, 'activity_order'),
    pages('garden_record_summaries', recordColumns, 'record_order'),
  ]);
  return {
    tasks: activities.map(taskFromRow),
    events: records.map((row) => ({
      id: String(row.id),
      gardenId: String(row.garden_id),
      order: Number(row.record_order),
      date: String(row.record_date),
      title: String(row.title),
      notes: String(row.notes),
      recordedAt: String(row.recorded_at),
      actorId: optional(row.actor_id) ?? null,
      eventVersion: Number(row.version),
      updatedAt: String(row.updated_at),
      kind: row.kind as WorkEvent['kind'],
      status: 'completed',
      bedId: optional(row.bed_id),
      bedName: optional(row.bed_name),
      plannedDate: optional(row.planned_date),
      deleted: !!row.deleted_at,
      ...(row.layout_only === true ? { layoutOnly: true } : {}),
      ...(row.plant_outcome
        ? { plantOutcome: plantOutcomeFromRecord(row.plant_outcome, String(row.record_date)) }
        : {}),
    })),
  };
}
