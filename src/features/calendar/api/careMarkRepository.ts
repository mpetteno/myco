/*
 * The care a garden puts aside, read from garden_care_marks and set or taken back through
 * mark_garden_care and unmark_garden_care. A mark keeps the id the app gave it, so a request sent
 * again writes nothing twice, and a mark already gone is taken back without an error. More marks
 * than one request takes go in several, each safe to send again for the same reason. A refusal
 * is the app's error, in the words of careMarkErrors.ts. See docs/activities.md, "Care after
 * planting".
 */

import { MAX_CARE_MARKS_PER_REQUEST, careMarkKinds } from '@/domain/calendar/careMarks';
import type { CareMark, CareMarkToSet } from '@/domain/calendar/careMarks';
import { getSupabaseClient } from '@/shared/supabase/client';
import { call } from '@/shared/supabase/database';
import { readAllAfter } from '@/shared/supabase/paging';
import { checked, isTextList, oneOf, text } from '@/shared/supabase/rows';
import type { DatabaseRow } from '@/shared/supabase/rows';

import { careMarkTexts } from './careMarkErrors';

const isKind = oneOf(careMarkKinds);

/** The care the gardens put aside, in the order it was. */
export async function loadCareMarks(gardenIds: readonly string[]): Promise<CareMark[]> {
  if (!gardenIds.length) return [];
  const client = getSupabaseClient();
  const rows = await readAllAfter(
    'mark_order',
    (after, limit) =>
      client
        .from('garden_care_marks')
        .select('id,garden_id,mark_order,kind,rule_id,crop_id,bed_id,area_ids,day')
        .in('garden_id', gardenIds)
        .gt('mark_order', after)
        .order('mark_order')
        .limit(limit),
    careMarkTexts,
  );
  return rows.map(careMarkFromRow);
}

/** Puts care aside in a garden: each mark under its own id. */
export async function markCare(gardenId: string, marks: readonly CareMarkToSet[]): Promise<void> {
  for (let sent = 0; sent < marks.length; sent += MAX_CARE_MARKS_PER_REQUEST) {
    const part = marks.slice(sent, sent + MAX_CARE_MARKS_PER_REQUEST);
    await call('mark_garden_care', { p_garden_id: gardenId, p_marks: part }, { texts: careMarkTexts });
  }
}

/** Takes marks of a garden back: their care is due, or followed, again. */
export async function unmarkCare(gardenId: string, ids: readonly string[]): Promise<void> {
  await call('unmark_garden_care', { p_garden_id: gardenId, p_ids: ids }, { texts: careMarkTexts });
}

function careMarkFromRow(row: DatabaseRow): CareMark {
  const of = {
    id: text(row, 'id'),
    gardenId: text(row, 'garden_id'),
    ruleId: text(row, 'rule_id'),
    cropId: text(row, 'crop_id'),
  };
  if (checked(row, 'kind', isKind) === 'not_followed') return { ...of, kind: 'not_followed' };
  return {
    ...of,
    kind: 'skipped',
    bedId: text(row, 'bed_id'),
    areaIds: checked(row, 'area_ids', isTextList),
    day: text(row, 'day'),
  };
}
