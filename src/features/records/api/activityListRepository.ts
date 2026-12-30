/*
 * Reads the work of one or more gardens for the calendars: activities from garden_activities and
 * records, without their scene, from the garden_record_summaries view, each in one pass. Deleted
 * records are included and marked. Of the changes of a planting that is done only the crops it put
 * in each area are kept. Every column is checked as it is read: a value of another
 * type or shape is unreadable, never taken as it came. Nothing is written here; a refusal becomes
 * the app's error in the words of activityListTexts (activityListErrors.ts). See docs/database.md, "Planning and
 * history".
 */

import { activityTypes, activityStatuses } from '@/domain/activities/activities';
import type { ListedActivity, Activity, ActivityType } from '@/domain/activities/activities';
import { validActivityChanges } from '@/domain/activities/activityProposals';
import { validWorkItems } from '@/domain/activities/activityWork';
import { validSpreadAmendments } from '@/domain/activities/amendments';
import { validCareLink } from '@/domain/activities/careLink';
import { validGreenManureCut } from '@/domain/activities/greenManurePlan';
import { mulchLaidPlaces } from '@/domain/activities/mulchLayers';
import { plantedCrops } from '@/domain/activities/plantedCrops';
import type { ListedRecord } from '@/domain/records/records';
import { validSeedbedLines } from '@/domain/seedbed/recordedSeedbed';
import { dataError } from '@/shared/errors/dataError';
import { getSupabaseClient } from '@/shared/supabase/client';
import { dataOf } from '@/shared/supabase/database';
import { readAllAfter } from '@/shared/supabase/paging';
import { boolean, checked, integer, oneOf, optionalInteger, optionalText, rowsOf, text } from '@/shared/supabase/rows';
import type { DatabaseRow } from '@/shared/supabase/rows';

import { activityListTexts } from './activityListErrors';
import { recordFromRow } from './recordRepository';

const activityColumns =
  'id,garden_id,activity_order,bed_id,bed_name,activity_type,planned_date,title,notes,status,version,completed_date,completed_notes,completion_record_id,work_recap,work_items,area_id,area_number,activity_changes,seedbed_lines,green_manure_sowing,green_manure_cut,source_draft_id,source_draft_version,completed_transplant_count,amendments,completed_amendments,care,area_numbers';

const recordColumns =
  'id,garden_id,record_order,record_date,title,notes,recorded_at,actor_id,kind,bed_id,bed_name,activity_planned_date,source_draft_id,version,updated_at,deleted_at,plant_outcome,area_numbers';

// The work that puts crops in the ground.
const plantingTypes: readonly ActivityType[] = ['planting', 'transplant'];

const isActivityType = oneOf(activityTypes);
const isActivityStatus = oneOf(activityStatuses);

export function activityFromRow(row: DatabaseRow): ListedActivity {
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
    ...(row.seedbed_lines != null ? { seedbedLines: checked(row, 'seedbed_lines', validSeedbedLines) } : {}),
    ...(boolean(row, 'green_manure_sowing') ? { greenManureSowing: true } : {}),
    activityType: checked(row, 'activity_type', isActivityType),
    plannedDate: text(row, 'planned_date'),
    title: text(row, 'title'),
    areaNumbers: optionalText(row, 'area_numbers'),
    notes: text(row, 'notes'),
    ...(row.work_items !== undefined
      ? { workRecap: optionalText(row, 'work_recap') ?? '', workItems: checked(row, 'work_items', validWorkItems) }
      : {}),
    status: checked(row, 'status', isActivityStatus),
    version: integer(row, 'version'),
    completedDate: optionalText(row, 'completed_date'),
    completedNotes: optionalText(row, 'completed_notes'),
    completionRecordId: optionalText(row, 'completion_record_id'),
    amendments: checked(row, 'amendments', validSpreadAmendments),
    completedAmendments: checked(row, 'completed_amendments', validSpreadAmendments),
    ...(row.care != null ? { care: checked(row, 'care', validCareLink) } : {}),
  };
}

/** The draft an activity came from, and that draft's version. Once the draft is deleted its id is none; the version stays. */
export function draftSourceFromRow(row: DatabaseRow): Pick<Activity, 'sourceDraftId' | 'plannedSourceVersion'> {
  return {
    sourceDraftId: optionalText(row, 'source_draft_id') || undefined,
    plannedSourceVersion: optionalInteger(row, 'source_draft_version') || undefined,
  };
}

/**
 * The planned and completed work of the gardens, and their records, the dated states of each
 * garden. An activity carries the draft it came from and how many plants its transplant set.
 */
export async function loadGardensWork(
  gardenIds: readonly string[],
): Promise<{ activities: readonly Activity[]; records: readonly ListedRecord[] }> {
  if (!gardenIds.length) return { activities: [], records: [] };
  const client = getSupabaseClient();
  // Checked beside the reads: without access they answer no rows, which would show an empty garden.
  const checkAccess = async () => {
    const readable = rowsOf(await dataOf(client.from('gardens').select('id').in('id', gardenIds), activityListTexts));
    if (readable.length !== new Set(gardenIds).size) throw dataError('calendar.gardenNoAccess');
  };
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
      activityListTexts,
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
      activityListTexts,
    ),
    checkAccess(),
  ]);
  return { activities: activities.map(listedActivityFromRow), records: records.map(listedRecordFromRow) };
}

// An activity as the calendars show it: with its draft, the plants its transplant set, of a
// planting that is done the crops it put in each area, and of a mulch still to lay the areas it covers.
function listedActivityFromRow(row: DatabaseRow): Activity {
  const activity = activityFromRow(row);
  const plants = activity.status === 'completed' && plantingTypes.includes(activity.activityType);
  const mulches = activity.status === 'planned' && activity.activityType === 'mulch';
  return {
    ...activity,
    ...draftSourceFromRow(row),
    completedTransplantCount: optionalInteger(row, 'completed_transplant_count'),
    ...(plants && row.activity_changes != null
      ? { planted: plantedCrops(checked(row, 'activity_changes', validActivityChanges)) }
      : {}),
    ...(mulches && row.activity_changes != null
      ? { mulched: mulchLaidPlaces(checked(row, 'activity_changes', validActivityChanges)) }
      : {}),
  };
}

// A record as the calendars show it: with the name of its bed and the draft it was made from, and
// marked when it was deleted.
function listedRecordFromRow(row: DatabaseRow): ListedRecord {
  return {
    ...recordFromRow(row),
    bedName: optionalText(row, 'bed_name'),
    sourceDraftId: optionalText(row, 'source_draft_id') || undefined,
    deleted: !!row.deleted_at,
  };
}
