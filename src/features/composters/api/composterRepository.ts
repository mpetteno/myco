/*
 * Records the composters of a garden as today's record through save_garden_composters, and
 * reads and records their fill levels in garden_composter_readings. Each write names the record
 * on screen, and a fill level also the last reading seen, so the database refuses one made
 * against an older state. See docs/saved-gardens.md, "Composters".
 */

import { fillLevels } from '@/domain/layout/composter';
import type { Composter, FillLevel } from '@/domain/layout/composter';
import type { GardenEventSnapshot, GardenEventDetails } from '@/domain/records/gardenHistory';
import { parseDay } from '@/domain/records/gardenHistory';
import { historyError } from '@/features/records/api/historyErrors';
import { recordWithSceneFromRow } from '@/features/records/api/recordRepository';
import { getSupabaseClient } from '@/shared/supabase/client';
import { readPage } from '@/shared/supabase/paging';
import { checked, integer, oneOf, rowOf, text } from '@/shared/supabase/rows';
import type { Row } from '@/shared/supabase/rows';
import { browserTimeZone } from '@/shared/supabase/timeZone';

export type FillReading = { id: string; order: number; percent: FillLevel; recordedAt: string };

export type FillPage = { readings: readonly FillReading[]; hasMore: boolean };

export type RecordedLayout = { id: string; version: number };

/**
 * The garden whose composters are recorded, and the recorded layout the change is made against;
 * a garden with nothing recorded yet is named by its own version.
 */
export type ComposterTarget = { gardenId: string; gardenVersion: number; layout: RecordedLayout | null };

/** The composter whose fill level is recorded, in the recorded layout on screen. */
export type FillTarget = { gardenId: string; binId: string; layout: RecordedLayout };

/** A new fill level for one day; `expected` is the id of the last reading seen. */
export type FillWrite = { expected: string | null; requestId: string; percent: FillLevel; day: string };

const PAGE_SIZE = 20;

const isFillLevel = oneOf(fillLevels);

/** Saves the composters as today's record; the app offers this only on today's layout. */
export async function saveActualComposters(
  { gardenId, gardenVersion, layout }: ComposterTarget,
  eventId: string,
  { title, notes }: GardenEventDetails,
  composters: readonly Composter[],
): Promise<GardenEventSnapshot> {
  const { data, error } = await getSupabaseClient()
    .rpc('save_garden_composters', {
      p_garden_id: gardenId,
      p_seen_record_id: layout?.id ?? null,
      p_seen_record_version: layout?.version ?? gardenVersion,
      p_record_id: eventId,
      p_time_zone: browserTimeZone(),
      p_title: title,
      p_composters: composters,
      p_notes: notes,
    })
    .single();
  if (error) throw historyError(error);
  return recordWithSceneFromRow(data);
}

/** The first instant after `day` in the browser's time zone, as ISO text. */
export function endOfInspectionDay(day: string): string {
  const parsed = parseDay(day);
  if (!parsed) throw new RangeError('Invalid inspection date.');
  const next = new Date(0);
  next.setFullYear(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate() + 1);
  next.setHours(0, 0, 0, 0);
  return next.toISOString();
}

/** Newest first, 20 at a time, up to the end of `day`; `before` is the order of the last reading shown. */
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
    .order('reading_order', { ascending: false });
  if (before !== undefined) query = query.lt('reading_order', before);
  const { rows, hasMore } = await readPage(PAGE_SIZE, (limit) => query.limit(limit));
  return { readings: rows.map(readingFromRow), hasMore };
}

export async function recordFillReading(
  { gardenId, binId, layout }: FillTarget,
  { expected, requestId, percent, day }: FillWrite,
): Promise<FillReading> {
  const { data, error } = await getSupabaseClient()
    .rpc('record_garden_composter_reading', {
      p_garden_id: gardenId,
      p_composter_id: binId,
      p_seen_record_id: layout.id,
      p_seen_record_version: layout.version,
      p_expected_reading_id: expected,
      p_request_id: requestId,
      p_percent: percent,
      p_day: day,
      p_time_zone: browserTimeZone(),
    })
    .single();
  if (error) throw error;
  return readingFromRow(rowOf(data));
}

function readingFromRow(row: Row): FillReading {
  return {
    id: text(row, 'id'),
    order: integer(row, 'reading_order'),
    percent: checked(row, 'percent', isFillLevel),
    recordedAt: text(row, 'recorded_at'),
  };
}
