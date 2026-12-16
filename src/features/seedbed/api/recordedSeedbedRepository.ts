/*
 * Reads the seedbed events of a garden (sowings, transplants, losses and discards) from
 * garden_seedbed_events, in the order recorded, and records a loss or discard through
 * record_garden_seedbed_adjustment. The database refuses a change that would take a crop's
 * balance below zero. See docs/history.md, "Seedbed".
 */

import type { GardenTask } from '@/domain/activities/workModel';
import type { SeedbedAdjustment, SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { activityFromRow } from '@/features/records/api/taskRepository';
import { timelineError } from '@/features/records/api/timelineErrors';
import { getSupabaseClient } from '@/shared/supabase/client';
import { READ_PAGE_SIZE } from '@/shared/supabase/paging';
import { browserTimeZone } from '@/shared/supabase/timeZone';

type SeedbedEventRow = {
  id: string;
  activity_id: string;
  record_id: string | null;
  event_order: number;
  event_date: string;
  kind: SeedbedEvent['kind'];
  notes: string;
  changes: SeedbedEvent['changes'];
};

export async function loadRecordedSeedbed(gardenId: string): Promise<SeedbedEvent[]> {
  const events: SeedbedEvent[] = [];
  let cursor = 0;
  while (true) {
    const { data, error } = await getSupabaseClient()
      .from('garden_seedbed_events')
      .select('id,activity_id,record_id,event_order,event_date,kind,notes,changes')
      .eq('garden_id', gardenId)
      .is('deleted_at', null)
      .gt('event_order', cursor)
      .order('event_order')
      .limit(READ_PAGE_SIZE);
    if (error) throw timelineError(error);
    const rows = data as readonly SeedbedEventRow[];
    for (const row of rows) {
      events.push({
        id: row.id,
        taskId: row.activity_id,
        layoutEventId: row.record_id ?? undefined,
        order: Number(row.event_order),
        date: row.event_date,
        kind: row.kind,
        notes: row.notes,
        changes: row.changes,
      });
    }
    if (rows.length < READ_PAGE_SIZE) return events;
    cursor = Number(rows.at(-1)!.event_order);
  }
}

export async function recordSeedbedAdjustment(
  gardenId: string,
  requestId: string,
  details: { kind: SeedbedAdjustment; date: string; cropKey: string; count: number; title: string; notes: string },
): Promise<GardenTask> {
  const { data, error } = await getSupabaseClient()
    .rpc('record_garden_seedbed_adjustment', {
      p_garden_id: gardenId,
      p_request_id: requestId,
      p_kind: details.kind,
      p_date: details.date,
      p_time_zone: browserTimeZone(),
      p_crop_key: details.cropKey,
      p_count: details.count,
      p_title: details.title,
      p_notes: details.notes,
    })
    .single();
  if (error) throw timelineError(error);
  return activityFromRow(data as Record<string, unknown>);
}
