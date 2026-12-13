import { plantOutcomeFromRecord } from '@/features/garden-timeline/plantOutcomes';
import { validateGarden } from '@/features/gardens/gardenDocument';
import type { GardenDocument } from '@/features/gardens/gardenDocument';
import { GardenStorageError } from '@/features/gardens/gardenErrors';
import { english } from '@/shared/i18n/i18n';
import { getSupabaseClient } from '@/shared/supabase/client';

import type { GardenEvent, GardenEventSnapshot } from './gardenHistory';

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

export function historyError(problem: unknown): GardenStorageError {
  if (problem instanceof GardenStorageError) return problem;
  const code = problem && typeof problem === 'object' && 'code' in problem ? problem.code : null;
  if (code === '42501' || code === 'P0002')
    return new GardenStorageError(english('history.accessRemoved'), false, 'history.accessRemoved');
  if (code === '40001') return new GardenStorageError(english('history.conflict'), true, 'history.conflict');
  if (code === 'P4501')
    return new GardenStorageError(english('seedbed.balanceExceeded'), false, 'seedbed.balanceExceeded');
  if (code === 'P0001') return new GardenStorageError(english('history.bedConflict'), false, 'history.bedConflict');
  if (code === '22023' || code === '23514')
    return new GardenStorageError(english('history.invalid'), false, 'history.invalid');
  return new GardenStorageError(english('history.connection'), false, 'history.connection');
}
// A record row carries the whole garden as it stood after the record: its scene.
export function parseHistorySnapshot(value: unknown): GardenEventSnapshot {
  const row = value as RecordRow;
  if (row?.deleted_at) throw historyError({ code: 'P0002' });
  const document = row?.scene;
  let invalid = true;
  try {
    invalid = !document || !!validateGarden(document);
  } catch {
    /* Reject unsupported stored formats. */
  }
  if (invalid || !document)
    throw new GardenStorageError(english('history.invalidLayout'), false, 'history.invalidLayout');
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
  if (!data) throw historyError({ code: 'P0002' });
  return parseHistorySnapshot(data);
}
// Every record of a garden in date order, for advice that depends on what grew where.
export async function loadSuggestionHistory(gardenId: string): Promise<GardenEventSnapshot[]> {
  const client = getSupabaseClient();
  const access = await client.from('gardens').select('id').eq('id', gardenId).maybeSingle();
  if (access.error) throw historyError(access.error);
  if (!access.data) throw historyError({ code: '42501' });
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
      .limit(200);
    if (error) throw historyError(error);
    const page = data as unknown as RecordRow[];
    rows.push(...page);
    if (page.length < 200) break;
    cursor = page.at(-1)!.record_order;
  }
  rows.sort((a, b) => a.record_date.localeCompare(b.record_date) || a.record_order - b.record_order);
  return rows.map(parseHistorySnapshot);
}
