/*
 * Reads the work of one or more gardens for the calendars: activities from garden_activities and
 * records, without their scene, from the garden_record_summaries view. Deleted records are
 * included and marked. Nothing is written here; taskError turns a refusal code into the app's
 * error. See docs/database.md, "Planning and history".
 */

import type { SupabaseClient } from '@supabase/supabase-js';

import type { GardenTask, WorkEvent } from '@/domain/activities/workModel';
import { plantOutcomeFromRecord } from '@/domain/records/plantOutcomes';
import { GardenStorageError, storageError, storageErrorForCode } from '@/shared/errors/gardenErrors';
import type { CodeMessages } from '@/shared/errors/gardenErrors';
import { getSupabaseClient } from '@/shared/supabase/client';
import { errorCodes } from '@/shared/supabase/errorCodes';
import { READ_PAGE_SIZE } from '@/shared/supabase/paging';

type Row = Record<string, unknown>;

const activityColumns =
  'id,garden_id,activity_order,bed_id,bed_name,activity_type,planned_date,title,notes,status,version,completed_date,completed_notes,completion_record_id,work_recap,work_items,area_id,area_number,activity_changes,seedbed_plan,green_manure_sowing,green_manure_cut';

const recordColumns =
  'id,garden_id,record_order,record_date,title,notes,recorded_at,actor_id,kind,bed_id,bed_name,planned_date,version,updated_at,deleted_at,layout_only,plant_outcome';

const taskMessages: CodeMessages = {
  [errorCodes.rowChanged]: 'calendar.conflict',
  [errorCodes.invalidInput]: 'calendar.invalid',
  [errorCodes.checkFailed]: 'calendar.invalid',
  [errorCodes.notAllowed]: 'calendar.noAccess',
  [errorCodes.notFound]: 'calendar.noAccess',
  [errorCodes.bedConflict]: 'history.bedConflict',
};

export function taskFromRow(row: Row): GardenTask {
  return {
    id: String(row.id),
    gardenId: String(row.garden_id),
    order: Number(row.activity_order),
    bedId: optional(row.bed_id) ?? '',
    bedName: optional(row.bed_name),
    ...(row.activity_changes != null
      ? {
          draftActivity: true,
          recordsLayout: (row.activity_changes as readonly unknown[]).length > 0 || !!row.green_manure_cut,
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
      ? { workRecap: optional(row.work_recap) ?? '', workItems: row.work_items as GardenTask['workItems'] }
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
  const refused = storageErrorForCode(problem, taskMessages);
  if (refused) return refused;
  if (problem instanceof Error && !(problem instanceof TypeError)) return new GardenStorageError(problem.message);
  return storageError('calendar.connection');
}

/** Activities are the planned and completed work; records are the dated states of the garden. */
export async function loadWork(
  gardenIds: readonly string[],
): Promise<{ tasks: readonly GardenTask[]; events: readonly WorkEvent[] }> {
  if (!gardenIds.length) return { tasks: [], events: [] };
  const client = getSupabaseClient();
  const access = await client.from('gardens').select('id').in('id', gardenIds);
  if (access.error) throw taskError(access.error);
  if (access.data.length !== new Set(gardenIds).size) throw storageError('calendar.gardenNoAccess');
  const [activities, records] = await Promise.all([
    readPages(client, gardenIds, { table: 'garden_activities', columns: activityColumns, order: 'activity_order' }),
    readPages(client, gardenIds, { table: 'garden_record_summaries', columns: recordColumns, order: 'record_order' }),
  ]);
  return { tasks: activities.map(taskFromRow), events: records.map(eventFromRow) };
}

function eventFromRow(row: Row): WorkEvent {
  return {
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
    ...(row.plant_outcome ? { plantOutcome: plantOutcomeFromRecord(row.plant_outcome, String(row.record_date)) } : {}),
  };
}

// Every page of one table for the gardens, in its order column.
async function readPages(
  client: SupabaseClient,
  gardenIds: readonly string[],
  { table, columns, order }: { table: string; columns: string; order: string },
): Promise<Row[]> {
  const result: Row[] = [];
  let cursor = 0;
  while (true) {
    const { data, error } = await client
      .from(table)
      .select(columns)
      .in('garden_id', gardenIds)
      .gt(order, cursor)
      .order(order)
      .limit(READ_PAGE_SIZE);
    if (error) throw taskError(error);
    const rows = data as unknown as readonly Row[];
    result.push(...rows);
    if (rows.length < READ_PAGE_SIZE) return result;
    cursor = Number(rows.at(-1)![order]);
  }
}

// The optional columns read here are text, uuid or date, so they arrive as text or null.
function optional(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  return typeof value === 'number' ? String(value) : undefined;
}
