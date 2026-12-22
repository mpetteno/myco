/*
 * Reads the work of one or more gardens for the calendars: activities from garden_activities and
 * records, without their scene, from the garden_record_summaries view, each in one pass. Deleted
 * records are included and marked. Every column is checked as it is read: a value of another
 * type or shape is unreadable, never taken as it came. Nothing is written here; a refusal becomes
 * the app's error in the words of taskTexts (taskErrors.ts). See docs/database.md, "Planning and
 * history".
 */

import { validActivityChanges } from '@/domain/activities/draftActivityPlan';
import type { PlannedTask } from '@/domain/activities/gardenTimeline';
import { validGreenManureCut } from '@/domain/activities/greenManurePlan';
import { validWorkItems } from '@/domain/activities/taskWork';
import { activityTypes, taskStatuses } from '@/domain/activities/workModel';
import type { GardenTask, WorkEvent } from '@/domain/activities/workModel';
import { validSeedbedPlanLines } from '@/domain/seedbed/recordedSeedbed';
import { dataError } from '@/shared/errors/dataError';
import { getSupabaseClient } from '@/shared/supabase/client';
import { dataOf } from '@/shared/supabase/database';
import { readAllAfter } from '@/shared/supabase/paging';
import { boolean, checked, integer, oneOf, optionalInteger, optionalText, rowsOf, text } from '@/shared/supabase/rows';
import type { Row } from '@/shared/supabase/rows';

import { recordFromRow } from './recordRepository';
import { taskTexts } from './taskErrors';

const activityColumns =
  'id,garden_id,activity_order,bed_id,bed_name,activity_type,planned_date,title,notes,status,version,completed_date,completed_notes,completion_record_id,work_recap,work_items,area_id,area_number,activity_changes,seedbed_plan,green_manure_sowing,green_manure_cut,source_draft_id,source_draft_version,completed_transplant_count';

const recordColumns =
  'id,garden_id,record_order,record_date,title,notes,recorded_at,actor_id,kind,bed_id,bed_name,activity_planned_date,version,updated_at,deleted_at,layout_only,plant_outcome';

const isActivityType = oneOf(activityTypes);
const isTaskStatus = oneOf(taskStatuses);

export function activityFromRow(row: Row): GardenTask {
  return {
    id: text(row, 'id'),
    gardenId: text(row, 'garden_id'),
    order: integer(row, 'activity_order'),
    bedId: optionalText(row, 'bed_id') ?? '',
    bedName: optionalText(row, 'bed_name'),
    ...(row.activity_changes != null
      ? {
          draftActivity: true,
          recordsLayout: checked(row, 'activity_changes', validActivityChanges).length > 0 || !!row.green_manure_cut,
          areaId: optionalText(row, 'area_id'),
          areaNumber: optionalInteger(row, 'area_number'),
        }
      : {}),
    ...(row.green_manure_cut ? { greenManureCut: checked(row, 'green_manure_cut', validGreenManureCut) } : {}),
    ...(row.seedbed_plan != null ? { seedbedPlan: checked(row, 'seedbed_plan', validSeedbedPlanLines) } : {}),
    ...(boolean(row, 'green_manure_sowing') ? { greenManureSowing: true } : {}),
    activityType: checked(row, 'activity_type', isActivityType),
    plannedDate: text(row, 'planned_date'),
    title: text(row, 'title'),
    notes: text(row, 'notes'),
    ...(row.work_items !== undefined
      ? { workRecap: optionalText(row, 'work_recap') ?? '', workItems: checked(row, 'work_items', validWorkItems) }
      : {}),
    status: checked(row, 'status', isTaskStatus),
    version: integer(row, 'version'),
    completedDate: optionalText(row, 'completed_date'),
    completedNotes: optionalText(row, 'completed_notes'),
    completionEventId: optionalText(row, 'completion_record_id'),
  };
}

/** The draft an activity came from, and that draft's version. Once the draft is deleted its id is none; the version stays. */
export function draftSourceFromRow(row: Row): Pick<PlannedTask, 'sourceDraftId' | 'plannedSourceVersion'> {
  return {
    sourceDraftId: optionalText(row, 'source_draft_id') || undefined,
    plannedSourceVersion: optionalInteger(row, 'source_draft_version') || undefined,
  };
}

/**
 * The planned and completed work of the gardens, and their records, the dated states of each
 * garden. A task carries the draft it came from and how many plants its transplant set.
 */
export async function loadGardensWork(
  gardenIds: readonly string[],
): Promise<{ tasks: readonly PlannedTask[]; events: readonly WorkEvent[] }> {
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
  return { tasks: activities.map(workTaskFromRow), events: records.map(workEventFromRow) };
}

// A task as the calendars show it: with its draft and the plants its transplant set.
function workTaskFromRow(row: Row): PlannedTask {
  return {
    ...activityFromRow(row),
    ...draftSourceFromRow(row),
    completedTransplantCount: optionalInteger(row, 'completed_transplant_count'),
  };
}

// A record as the calendars show it: with the name of its bed, and marked when it was deleted.
function workEventFromRow(row: Row): WorkEvent {
  return { ...recordFromRow(row), bedName: optionalText(row, 'bed_name'), deleted: !!row.deleted_at };
}
