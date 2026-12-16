/*
 * Reads the work of one or more gardens for the calendars: activities from garden_activities and
 * records, without their scene, from the garden_record_summaries view. Deleted records are
 * included and marked. Nothing is written here; a refusal becomes the app's error in the words
 * of taskTexts (taskErrors.ts). See docs/database.md, "Planning and history".
 */

import type { GardenTask, WorkEvent } from '@/domain/activities/workModel';
import { dataError } from '@/shared/errors/dataError';
import { getSupabaseClient } from '@/shared/supabase/client';
import { dataOf } from '@/shared/supabase/database';
import { readAllAfter } from '@/shared/supabase/paging';
import { optionalText, rowsOf } from '@/shared/supabase/rows';
import type { Row } from '@/shared/supabase/rows';

import { recordFromRow } from './recordRepository';
import { taskTexts } from './taskErrors';

const activityColumns =
  'id,garden_id,activity_order,bed_id,bed_name,activity_type,planned_date,title,notes,status,version,completed_date,completed_notes,completion_record_id,work_recap,work_items,area_id,area_number,activity_changes,seedbed_plan,green_manure_sowing,green_manure_cut';

const recordColumns =
  'id,garden_id,record_order,record_date,title,notes,recorded_at,actor_id,kind,bed_id,bed_name,activity_planned_date,version,updated_at,deleted_at,layout_only,plant_outcome';

export function activityFromRow(row: Row): GardenTask {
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

/** Activities are the planned and completed work; records are the dated states of the garden. */
export async function loadWork(
  gardenIds: readonly string[],
): Promise<{ tasks: readonly GardenTask[]; events: readonly WorkEvent[] }> {
  if (!gardenIds.length) return { tasks: [], events: [] };
  const client = getSupabaseClient();
  const readable = rowsOf(await dataOf(client.from('gardens').select('id').in('id', gardenIds), taskTexts));
  if (readable.length !== new Set(gardenIds).size) throw dataError('calendar.gardenNoAccess');
  const [activities, records] = await Promise.all([
    readAllAfter(
      'activity_order',
      (after, limit) =>
        client
          .from('garden_activities')
          .select(activityColumns)
          .in('garden_id', gardenIds)
          .gt('activity_order', after)
          .order('activity_order')
          .limit(limit),
      taskTexts,
    ),
    readAllAfter(
      'record_order',
      (after, limit) =>
        client
          .from('garden_record_summaries')
          .select(recordColumns)
          .in('garden_id', gardenIds)
          .gt('record_order', after)
          .order('record_order')
          .limit(limit),
      taskTexts,
    ),
  ]);
  return { tasks: activities.map(activityFromRow), events: records.map(workEventFromRow) };
}

// A record as the calendars show it: with the name of its bed, and marked when it was deleted.
function workEventFromRow(row: Row): WorkEvent {
  return { ...recordFromRow(row), bedName: optionalText(row, 'bed_name'), deleted: !!row.deleted_at };
}

// The optional columns read here are text, uuid or date, so they arrive as text or null.
function optional(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  return typeof value === 'number' ? String(value) : undefined;
}
