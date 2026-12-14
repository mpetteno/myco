import type { Composter, FillLevel } from '@/domain/layout/composter';
import type { GardenEventSnapshot, GardenEventDetails } from '@/domain/records/gardenHistory';
import { parseDay } from '@/domain/records/gardenHistory';
import { historyError, parseHistorySnapshot } from '@/features/actual-state/historyRepository';
import { getSupabaseClient } from '@/shared/supabase/client';

type ReadingRow = { id: string; reading_order: number; percent: FillLevel; recorded_at: string };
export type FillReading = { id: string; order: number; percent: FillLevel; recordedAt: string };
export type FillPage = { readings: readonly FillReading[]; hasMore: boolean };
export type RecordedLayout = { id: string; version: number };
const PAGE_SIZE = 20;

const readingFromRow = (row: ReadingRow): FillReading => ({
  id: row.id,
  order: Number(row.reading_order),
  percent: row.percent,
  recordedAt: row.recorded_at,
});

export async function saveActualComposters(
  gardenId: string,
  layout: RecordedLayout | null,
  eventId: string,
  { date, title, notes }: GardenEventDetails,
  composters: readonly Composter[],
): Promise<GardenEventSnapshot> {
  const { data, error } = await getSupabaseClient()
    .rpc('save_garden_composters', {
      p_garden_id: gardenId,
      p_layout_id: layout?.id ?? null,
      p_layout_version: layout?.version ?? null,
      p_record_id: eventId,
      p_date: date,
      p_title: title,
      p_composters: composters,
      p_notes: notes,
    })
    .single();
  if (error) throw historyError(error);
  return parseHistorySnapshot(data);
}

export function endOfInspectionDay(day: string): string {
  const parsed = parseDay(day);
  if (!parsed) throw new RangeError('Invalid inspection date.');
  const next = new Date(0);
  next.setFullYear(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate() + 1);
  next.setHours(0, 0, 0, 0);
  return next.toISOString();
}

export async function loadFillReadings(
  gardenId: string,
  binId: string,
  day: string,
  before?: number,
): Promise<FillPage> {
  let query = getSupabaseClient()
    .from('garden_composter_readings')
    .select('id,reading_order,percent,recorded_at')
    .eq('garden_id', gardenId)
    .eq('composter_id', binId)
    .lt('recorded_at', endOfInspectionDay(day))
    .order('reading_order', { ascending: false })
    .limit(PAGE_SIZE + 1);
  if (before !== undefined) query = query.lt('reading_order', before);
  const { data, error } = await query;
  if (error) throw error;
  return {
    readings: (data as readonly ReadingRow[]).slice(0, PAGE_SIZE).map(readingFromRow),
    hasMore: data.length > PAGE_SIZE,
  };
}

export async function recordFillReading(
  gardenId: string,
  binId: string,
  layout: RecordedLayout,
  expected: string | null,
  requestId: string,
  percent: FillLevel,
  day: string,
): Promise<FillReading> {
  const { data, error } = await getSupabaseClient()
    .rpc('record_garden_composter_fill', {
      p_garden_id: gardenId,
      p_composter_id: binId,
      p_layout_id: layout.id,
      p_layout_version: layout.version,
      p_expected_reading_id: expected,
      p_request_id: requestId,
      p_percent: percent,
      p_day: day,
      p_time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC',
    })
    .single();
  if (error) throw error;
  return readingFromRow(data as ReadingRow);
}
