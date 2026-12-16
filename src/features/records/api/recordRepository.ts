/*
 * Reads the records of a garden from garden_records, each with its scene: the whole garden as it
 * stood after the record. A deleted record, or a scene the app's own validation rejects, is an
 * error, never an empty garden. recordFromRow is the one reader of a record's own columns: the
 * calendar adds its two to it. A refusal becomes the app's error in the words of historyTexts
 * (historyErrors.ts). See docs/database.md, "Planning and history".
 */

import { validateGarden } from '@/domain/gardens/gardenDocument';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { GardenEvent, GardenEventSnapshot, RecordKind } from '@/domain/records/gardenHistory';
import { plantOutcomeFromRecord } from '@/domain/records/plantOutcomes';
import { dataError } from '@/shared/errors/dataError';
import { getSupabaseClient } from '@/shared/supabase/client';
import { readOne } from '@/shared/supabase/database';
import { readAllAfter } from '@/shared/supabase/paging';
import { checked, integer, oneOf, optionalText, rowOf, text } from '@/shared/supabase/rows';
import type { Row } from '@/shared/supabase/rows';

import { historyError, historyTexts } from './historyErrors';

// The two kinds the database writes.
const isRecordKind = oneOf<RecordKind>(['layout', 'bed']);

const recordColumns =
  'id,garden_id,record_order,record_date,title,notes,recorded_at,actor_id,kind,bed_id,activity_planned_date,version,updated_at,layout_only,plant_outcome,scene';

/** A record's own columns, without its scene: what the history and the calendars both read. */
export function recordFromRow(row: Row): GardenEvent {
  return {
    id: text(row, 'id'),
    gardenId: text(row, 'garden_id'),
    order: integer(row, 'record_order'),
    date: text(row, 'record_date'),
    title: text(row, 'title'),
    notes: text(row, 'notes'),
    recordedAt: text(row, 'recorded_at'),
    actorId: optionalText(row, 'actor_id') ?? null,
    eventVersion: integer(row, 'version'),
    updatedAt: text(row, 'updated_at'),
    kind: checked(row, 'kind', isRecordKind),
    status: 'completed',
    bedId: optionalText(row, 'bed_id'),
    plannedDate: optionalText(row, 'activity_planned_date'),
    ...(row.layout_only === true ? { layoutOnly: true } : {}),
    ...(row.plant_outcome ? { plantOutcome: plantOutcomeFromRecord(row.plant_outcome) } : {}),
  };
}

/** A record row carries the whole garden as it stood after the record: its scene. */
export function recordWithSceneFromRow(value: unknown): GardenEventSnapshot {
  const row = rowOf(value);
  if (row.deleted_at) throw dataError('history.accessRemoved');
  const document = row.scene;
  if (!isScene(document)) throw dataError('history.invalidLayout');
  return { ...recordFromRow(row), document };
}

export async function loadRecord(gardenId: string, id: string): Promise<GardenEventSnapshot> {
  const row = await readOne(
    getSupabaseClient()
      .from('garden_records')
      .select(recordColumns)
      .eq('garden_id', gardenId)
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle(),
    { ...historyTexts, gone: 'history.accessRemoved' },
  );
  return recordWithSceneFromRow(row);
}

/** Every record of a garden in date order, for advice that depends on what grew where. */
export async function loadRecords(gardenId: string): Promise<GardenEventSnapshot[]> {
  const client = getSupabaseClient();
  const access = await client.from('gardens').select('id').eq('id', gardenId).maybeSingle();
  if (access.error) throw historyError(access.error);
  if (!access.data) throw dataError('history.accessRemoved');
  const rows = await readAllAfter(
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
    historyTexts,
  );
  return rows.map(recordWithSceneFromRow).sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
}

// A scene the app's own validation accepts; a stored format it cannot read is refused too.
function isScene(value: unknown): value is GardenDocument {
  if (!value || typeof value !== 'object') return false;
  try {
    return !validateGarden(value as GardenDocument);
  } catch {
    return false;
  }
}
