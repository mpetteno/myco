/*
 * Reads the seedbed events of a garden (sowings, transplants, losses and discards) from
 * garden_seedbed_events, in the order recorded, and records a loss or discard through
 * record_garden_seedbed_adjustment. The database refuses a change that would take a crop's
 * balance below zero. See docs/actual-state.md, "Seedbed".
 */

import type { ListedActivity } from '@/domain/activities/activities';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { activityTexts } from '@/features/records/api/activityErrors';
import { activityFromRow } from '@/features/records/api/activityListRepository';
import type { SeedbedAdjustmentDetails } from '@/features/seedbed/types/seedbedAdjustment';
import { getSupabaseClient } from '@/shared/supabase/client';
import { call } from '@/shared/supabase/database';
import { readAllAfter } from '@/shared/supabase/paging';
import { checked, integer, oneOf, optionalText, rowOf, text } from '@/shared/supabase/rows';
import type { DatabaseRow } from '@/shared/supabase/rows';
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
    activityTexts,
  );
  return rows.map(seedbedEventFromRow);
}

export async function recordSeedbedAdjustment(
  gardenId: string,
  requestId: string,
  details: SeedbedAdjustmentDetails,
): Promise<ListedActivity> {
  const data = await call(
    'record_garden_seedbed_adjustment',
    {
      p_garden_id: gardenId,
      p_request_id: requestId,
      p_kind: details.kind,
      p_date: details.date,
      p_time_zone: browserTimeZone(),
      p_crop_key: details.cropKey,
      p_count: details.count,
      p_title: details.title,
      p_notes: details.notes,
      p_photo_path: details.photoPath ?? null,
    },
    { oneRow: true, texts: activityTexts },
  );
  return activityFromRow(rowOf(data));
}

// The changes are JSON the database wrote itself; their shape is not checked here.
function seedbedEventFromRow(row: DatabaseRow): SeedbedEvent {
  return {
    id: text(row, 'id'),
    activityId: text(row, 'activity_id'),
    layoutRecordId: optionalText(row, 'record_id'),
    order: integer(row, 'event_order'),
    date: text(row, 'event_date'),
    kind: checked(row, 'kind', isSeedbedEventKind),
    notes: text(row, 'notes'),
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the database writes the changes itself, from the checked request
    changes: row.changes as SeedbedEvent['changes'],
  };
}
