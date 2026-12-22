/*
 * Records the composters of a garden as today's record through save_garden_composters, and
 * reads and records their fill levels in garden_composter_readings. Each write names the record
 * on screen, and a fill level also the last reading seen, so the database refuses one made
 * against an older state. See docs/saved-gardens.md, "Composters".
 */

import { fillLevels } from '@/domain/layout/composter';
import type { Composter, FillLevel } from '@/domain/layout/composter';
import type { RecordWithScene, RecordDetails } from '@/domain/records/records';
import type { FillPage, ComposterReading, RecordedLayout } from '@/features/composters/types/composterReadings';
import { recordTexts } from '@/features/records/api/recordErrors';
import { recordWithSceneFromRow } from '@/features/records/api/recordRepository';
import { getSupabaseClient } from '@/shared/supabase/client';
import { call } from '@/shared/supabase/database';
import { readPage } from '@/shared/supabase/paging';
import { checked, integer, oneOf, rowOf, text } from '@/shared/supabase/rows';
import type { DatabaseRow } from '@/shared/supabase/rows';
import { browserTimeZone } from '@/shared/supabase/timeZone';
import { endOfDay } from '@/shared/units/days';

import { fillLoadTexts, fillSaveTexts } from './composterErrors';

/**
 * The garden whose composters are recorded, and the recorded layout the change is made against;
 * a garden with nothing recorded yet is named by its own version.
 */
export type ComposterTarget = { gardenId: string; gardenVersion: number; layout: RecordedLayout | null };

/** The composter whose fill level is recorded, in the recorded layout on screen. */
export type FillTarget = { gardenId: string; composterId: string; layout: RecordedLayout };

/** A new fill level for one day; `expected` is the id of the last reading seen. */
export type FillWrite = { expected: string | null; requestId: string; percent: FillLevel; day: string };

const PAGE_SIZE = 20;

const isFillLevel = oneOf(fillLevels);

/** Saves the composters as today's record; the app offers this only on today's layout. */
export async function saveComposters(
  { gardenId, gardenVersion, layout }: ComposterTarget,
  recordId: string,
  { title, notes }: RecordDetails,
  composters: readonly Composter[],
): Promise<RecordWithScene> {
  const data = await call(
    'save_garden_composters',
    {
      p_garden_id: gardenId,
      p_seen_record_id: layout?.id ?? null,
      p_seen_record_version: layout?.version ?? gardenVersion,
      p_record_id: recordId,
      p_time_zone: browserTimeZone(),
      p_title: title,
      p_composters: composters,
      p_notes: notes,
    },
    { oneRow: true, texts: recordTexts },
  );
  return recordWithSceneFromRow(data);
}

/** Newest first, 20 at a time, up to the end of `day`; `before` is the order of the last reading shown. */
export async function loadComposterReadings(
  gardenId: string,
  composterId: string,
  day: string,
  before?: number,
): Promise<FillPage> {
  let query = getSupabaseClient()
    .from('garden_composter_readings')
    .select('id,reading_order,percent,recorded_at')
    .eq('garden_id', gardenId)
    .eq('composter_id', composterId)
    .lt('recorded_at', endOfDay(day))
    .order('reading_order', { ascending: false });
  if (before !== undefined) query = query.lt('reading_order', before);
  const { rows, hasMore } = await readPage(PAGE_SIZE, (limit) => query.limit(limit), fillLoadTexts);
  return { readings: rows.map(readingFromRow), hasMore };
}

export async function recordComposterReading(
  { gardenId, composterId, layout }: FillTarget,
  { expected, requestId, percent, day }: FillWrite,
): Promise<ComposterReading> {
  const data = await call(
    'record_garden_composter_reading',
    {
      p_garden_id: gardenId,
      p_composter_id: composterId,
      p_seen_record_id: layout.id,
      p_seen_record_version: layout.version,
      p_expected_reading_id: expected,
      p_request_id: requestId,
      p_percent: percent,
      p_day: day,
      p_time_zone: browserTimeZone(),
    },
    { oneRow: true, texts: fillSaveTexts },
  );
  return readingFromRow(rowOf(data));
}

function readingFromRow(row: DatabaseRow): ComposterReading {
  return {
    id: text(row, 'id'),
    order: integer(row, 'reading_order'),
    percent: checked(row, 'percent', isFillLevel),
    recordedAt: text(row, 'recorded_at'),
  };
}
