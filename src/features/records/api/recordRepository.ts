/*
 * Reads the records of a garden from garden_records, each with its scene: the whole garden as it
 * stood after the record. A deleted record, or a scene the app's own validation rejects, is an
 * error, never an empty garden. recordFromRow is the one reader of a record's own columns: the
 * calendar adds its two to it. A refusal becomes the app's error in the words of recordTexts
 * (recordErrors.ts). See docs/database.md, "Planning and history".
 */

import { validateGarden, validDocumentShape } from '@/domain/gardens/gardenDocument';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { RecordedComposterChange } from '@/domain/records/composterChange';
import type { PlantOutcome } from '@/domain/records/plantOutcomes';
import type { GardenRecord, RecordWithScene, RecordKind } from '@/domain/records/records';
import { dataError, dataErrorOfKind } from '@/shared/errors/dataError';
import { getSupabaseClient } from '@/shared/supabase/client';
import { dataOf, readOne } from '@/shared/supabase/database';
import { readAllAfter } from '@/shared/supabase/paging';
import { checked, integer, oneOf, optionalText, rowOf, text } from '@/shared/supabase/rows';
import type { DatabaseRow } from '@/shared/supabase/rows';

import { recordTexts } from './recordErrors';

// The two kinds the database writes.
const isRecordKind = oneOf<RecordKind>(['layout', 'bed']);

const recordColumns =
  'id,garden_id,record_order,record_date,title,notes,recorded_at,actor_id,kind,bed_id,activity_planned_date,version,updated_at,layout_only,plant_outcome,composter_change,scene';

/** A record's own columns, without its scene: what the history and the calendars both read. */
export function recordFromRow(row: DatabaseRow): GardenRecord {
  return {
    id: text(row, 'id'),
    gardenId: text(row, 'garden_id'),
    order: integer(row, 'record_order'),
    date: text(row, 'record_date'),
    title: text(row, 'title'),
    notes: text(row, 'notes'),
    recordedAt: text(row, 'recorded_at'),
    actorId: optionalText(row, 'actor_id') ?? null,
    version: integer(row, 'version'),
    updatedAt: text(row, 'updated_at'),
    kind: checked(row, 'kind', isRecordKind),
    status: 'completed',
    bedId: optionalText(row, 'bed_id'),
    plannedDate: optionalText(row, 'activity_planned_date'),
    ...(row.layout_only === true ? { layoutOnly: true } : {}),
    ...(row.plant_outcome ? { plantOutcome: storedOutcome(row.plant_outcome) } : {}),
    ...(row.composter_change ? { composterChange: storedComposterChange(row.composter_change) } : {}),
  };
}

/** A record row carries the whole garden as it stood after the record: its scene. */
export function recordWithSceneFromRow(value: unknown): RecordWithScene {
  const row = rowOf(value);
  if (row.deleted_at) throw dataErrorOfKind('gone', recordTexts);
  const { scene } = row;
  if (!isScene(scene)) throw dataError('record.invalidLayout');
  return { ...recordFromRow(row), scene };
}

export async function loadRecord(gardenId: string, id: string): Promise<RecordWithScene> {
  const row = await readOne(
    getSupabaseClient()
      .from('garden_records')
      .select(recordColumns)
      .eq('garden_id', gardenId)
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle(),
    recordTexts,
  );
  return recordWithSceneFromRow(row);
}

/** Every record of a garden in date order, for advice that depends on what grew where. */
export async function loadRecords(gardenId: string): Promise<RecordWithScene[]> {
  const client = getSupabaseClient();
  // Checked beside the read: without access it answers no rows, which would be an empty history.
  const checkAccess = async () => {
    const garden = await dataOf(client.from('gardens').select('id').eq('id', gardenId).maybeSingle(), recordTexts);
    if (!garden) throw dataErrorOfKind('gone', recordTexts);
  };
  const [rows] = await Promise.all([
    readAllAfter(
      'record_order',
      (after, limit) =>
        client
          .from('garden_records')
          .select(recordColumns)
          .eq('garden_id', gardenId)
          .is('deleted_at', null)
          .gt('record_order', after)
          .order('record_order')
          .limit(limit),
      recordTexts,
    ),
    checkAccess(),
  ]);
  return rows.map(recordWithSceneFromRow).sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
}

// A scene the app's own validation accepts; a stored format it cannot read is refused too.
function isScene(value: unknown): value is GardenDocument {
  if (!validDocumentShape(value)) return false;
  try {
    return !validateGarden(value);
  } catch {
    return false;
  }
}

// A record's outcome as stored: record_garden_plant_outcome always writes its groups.
function storedOutcome(value: unknown): PlantOutcome {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the database writes the outcome whole from the checked input; a guard would be a second model of it (question 6zm-3)
  return value as PlantOutcome;
}

// What happened to a composter as stored: save_garden_composters works it out from the two layouts.
function storedComposterChange(value: unknown): RecordedComposterChange {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the database writes the change whole from checked layouts; a guard would be a second model of it (question 6zm-3)
  return value as RecordedComposterChange;
}
