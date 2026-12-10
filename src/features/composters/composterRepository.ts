import { getSupabaseClient } from '../../shared/supabase/client';
import { parseDay } from '../history/gardenHistory';
import type { FillLevel } from './composter';

type ReadingRow = { id: string; reading_order: number; percent: FillLevel; recorded_at: string };
export type FillReading = { id: string; order: number; percent: FillLevel; recordedAt: string };
export type FillPage = { readings: FillReading[]; hasMore: boolean };
export type RecordedLayout = { id: string; version: number };
const pageSize = 20;

const readingFromRow = (row: ReadingRow): FillReading => ({
  id: row.id, order: Number(row.reading_order), percent: row.percent, recordedAt: row.recorded_at,
});

export function endOfInspectionDay(day: string) {
  const parsed = parseDay(day);
  if (!parsed) throw new RangeError('Invalid inspection date.');
  const next = new Date(0);
  next.setFullYear(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate() + 1);
  next.setHours(0, 0, 0, 0);
  return next.toISOString();
}

export async function loadFillReadings(gardenId: string, binId: string, day: string, before?: number): Promise<FillPage> {
  let query = getSupabaseClient().from('garden_composter_readings').select('id,reading_order,percent,recorded_at')
    .eq('garden_id', gardenId).eq('composter_id', binId).lt('recorded_at', endOfInspectionDay(day))
    .order('reading_order', { ascending: false }).limit(pageSize + 1);
  if (before !== undefined) query = query.lt('reading_order', before);
  const { data, error } = await query;
  if (error) throw error;
  return { readings: (data as ReadingRow[]).slice(0, pageSize).map(readingFromRow), hasMore: data.length > pageSize };
}

export async function recordFillReading(gardenId: string, binId: string, layout: RecordedLayout,
  expected: string | null, requestId: string, percent: FillLevel, day: string): Promise<FillReading> {
  const { data, error } = await getSupabaseClient().rpc('record_garden_composter_fill', {
    p_garden_id: gardenId, p_composter_id: binId, p_layout_id: layout.id, p_layout_version: layout.version,
    p_expected_reading_id: expected, p_request_id: requestId, p_percent: percent, p_day: day,
    p_time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC',
  }).single();
  if (error) throw error;
  return readingFromRow(data as ReadingRow);
}
