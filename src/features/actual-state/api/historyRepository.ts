/*
 * Reads the records of a garden from garden_records, each with its scene: the whole garden as it
 * stood after the record. A deleted record, or a scene the app's own validation rejects, is an
 * error, never an empty garden. historyError turns the database's refusal codes into the app's
 * errors. See docs/database.md, "Planning and history".
 */

import { validateGarden } from '@/domain/gardens/gardenDocument';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { GardenEvent, GardenEventSnapshot } from '@/domain/records/gardenHistory';
import { plantOutcomeFromRecord } from '@/domain/records/plantOutcomes';
import { GardenStorageError, storageError, storageErrorForCode } from '@/shared/errors/gardenErrors';
import type { CodeMessages } from '@/shared/errors/gardenErrors';
import { getSupabaseClient } from '@/shared/supabase/client';
import { errorCodes } from '@/shared/supabase/errorCodes';
import { READ_PAGE_SIZE } from '@/shared/supabase/paging';

type RecordRow = {
  id: string;
  garden_id: string;
  record_order: number;
  record_date: string;
  title: string;
  notes: string;
  recorded_at: string;
  actor_id: string | null;
  scene?: GardenDocument;
  version: number;
  updated_at: string;
  deleted_at?: string | null;
  kind: 'layout' | 'bed';
  bed_id: string | null;
  planned_date: string | null;
  layout_only?: boolean;
  plant_outcome?: unknown;
};

const columns =
  'id,garden_id,record_order,record_date,title,notes,recorded_at,actor_id,kind,bed_id,planned_date,version,updated_at,layout_only,plant_outcome,scene';

const historyMessages: CodeMessages = {
  [errorCodes.notAllowed]: 'history.accessRemoved',
  [errorCodes.notFound]: 'history.accessRemoved',
  [errorCodes.rowChanged]: 'history.conflict',
  [errorCodes.seedbedBalanceExceeded]: 'seedbed.balanceExceeded',
  [errorCodes.bedConflict]: 'history.bedConflict',
  [errorCodes.invalidInput]: 'history.invalid',
  [errorCodes.checkFailed]: 'history.invalid',
};

export function historyError(problem: unknown): GardenStorageError {
  if (problem instanceof GardenStorageError) return problem;
  return storageErrorForCode(problem, historyMessages) ?? storageError('history.connection');
}

/** A record row carries the whole garden as it stood after the record: its scene. */
export function parseHistorySnapshot(value: unknown): GardenEventSnapshot {
  const row = value as RecordRow;
  if (row?.deleted_at) throw storageError('history.accessRemoved');
  const document = row?.scene;
  let invalid = true;
  try {
    invalid = !document || !!validateGarden(document);
  } catch {
    /* Reject unsupported stored formats. */
  }
  if (invalid || !document) throw storageError('history.invalidLayout');
  return { ...eventFromRow(row), document };
}

export async function loadGardenEvent(gardenId: string, id: string): Promise<GardenEventSnapshot> {
  const { data, error } = await getSupabaseClient()
    .from('garden_records')
    .select(columns)
    .eq('garden_id', gardenId)
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) throw historyError(error);
  if (!data) throw storageError('history.accessRemoved');
  return parseHistorySnapshot(data);
}

/** Every record of a garden in date order, for advice that depends on what grew where. */
export async function loadSuggestionHistory(gardenId: string): Promise<GardenEventSnapshot[]> {
  const client = getSupabaseClient();
  const access = await client.from('gardens').select('id').eq('id', gardenId).maybeSingle();
  if (access.error) throw historyError(access.error);
  if (!access.data) throw storageError('history.accessRemoved');
  const rows: RecordRow[] = [];
  let cursor = 0;
  while (true) {
    const { data, error } = await client
      .from('garden_records')
      .select(columns)
      .eq('garden_id', gardenId)
      .is('deleted_at', null)
      .gt('record_order', cursor)
      .order('record_order')
      .limit(READ_PAGE_SIZE);
    if (error) throw historyError(error);
    const page = data as unknown as readonly RecordRow[];
    rows.push(...page);
    if (page.length < READ_PAGE_SIZE) break;
    cursor = page.at(-1)!.record_order;
  }
  rows.sort((a, b) => a.record_date.localeCompare(b.record_date) || a.record_order - b.record_order);
  return rows.map(parseHistorySnapshot);
}

const eventFromRow = (row: RecordRow): GardenEvent => ({
  id: row.id,
  gardenId: row.garden_id,
  order: row.record_order,
  date: row.record_date,
  title: row.title,
  notes: row.notes,
  recordedAt: row.recorded_at,
  actorId: row.actor_id,
  eventVersion: row.version,
  updatedAt: row.updated_at,
  kind: row.kind,
  status: 'completed',
  bedId: row.bed_id ?? undefined,
  plannedDate: row.planned_date ?? undefined,
  ...(row.layout_only ? { layoutOnly: true } : {}),
  ...(row.plant_outcome ? { plantOutcome: plantOutcomeFromRecord(row.plant_outcome, row.record_date) } : {}),
});
