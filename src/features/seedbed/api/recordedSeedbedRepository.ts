/*
 * Reads the seedbed events of a garden (sowings, transplants, losses and discards) from
 * garden_seedbed_events, in the order recorded, and records a loss or discard through
 * record_garden_seedbed_adjustment. The database refuses a change that would take a crop's
 * balance below zero. See docs/history.md, "Seedbed".
 */

import type { GardenTask } from '@/domain/activities/workModel';
import type { SeedbedAdjustment, SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { activityFromRow } from '@/features/records/api/taskRepository';
import { timelineError, timelineTexts } from '@/features/records/api/timelineErrors';
import { getSupabaseClient } from '@/shared/supabase/client';
import { readAllAfter } from '@/shared/supabase/paging';
import { checked, integer, oneOf, optionalText, text } from '@/shared/supabase/rows';
import type { Row } from '@/shared/supabase/rows';
import { browserTimeZone } from '@/shared/supabase/timeZone';

const isSeedbedEventKind = oneOf<SeedbedEvent['kind']>([
  'seedbed_sowing',
  'transplant',
  'seedbed_loss',
  'seedbed_discard',
]);

export async function loadRecordedSeedbed(gardenId: string): Promise<SeedbedEvent[]> {
  const rows = await readAllAfter(
    'event_order',
    (after, limit) =>
      getSupabaseClient()
        .from('garden_seedbed_events')
        .select('id,activity_id,record_id,event_order,event_date,kind,notes,changes')
        .eq('garden_id', gardenId)
        .is('deleted_at', null)
        .gt('event_order', after)
        .order('event_order')
        .limit(limit),
    timelineTexts,
  );
  return rows.map(seedbedEventFromRow);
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

// The changes are JSON the database wrote itself; their shape is not checked here.
function seedbedEventFromRow(row: Row): SeedbedEvent {
  return {
    id: text(row, 'id'),
    taskId: text(row, 'activity_id'),
    layoutEventId: optionalText(row, 'record_id'),
    order: integer(row, 'event_order'),
    date: text(row, 'event_date'),
    kind: checked(row, 'kind', isSeedbedEventKind),
    notes: text(row, 'notes'),
    changes: row.changes as SeedbedEvent['changes'],
  };
}
