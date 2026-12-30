/*
 * Changes an activity once it is done: takes it back, through undo_garden_activity, or leaves a
 * completed planting with the plants of its first turn, through split_garden_planting. Each call
 * names the version of the activity the person saw and a request id, so a retry is safe and a
 * stale version is refused. The database takes the work out of the activity's record and of every
 * later one, and refuses when later work depends on it. See docs/activities.md, "Undo an activity",
 * and docs/activities.md, "Divide a planting into turns".
 */

import type { Activity } from '@/domain/activities/activities';
import type { WorkItem } from '@/domain/activities/activityWork';
import { call } from '@/shared/supabase/database';

import { activityTexts } from './activityErrors';

/** The words and the plants a completed planting keeps as the first turn of its area. */
export type FirstTurn = {
  readonly positions: readonly string[];
  readonly title: string;
  readonly workItems: readonly WorkItem[];
};

/** Takes a completed activity back: it leaves its day and every later record, and is to do again. */
export async function undoActivity(
  current: Pick<Activity, 'id' | 'gardenId' | 'version'>,
  requestId: string,
): Promise<void> {
  await call(
    'undo_garden_activity',
    {
      p_garden_id: current.gardenId,
      p_activity_id: current.id,
      p_expected_version: current.version,
      p_request_id: requestId,
    },
    { texts: activityTexts },
  );
}

/** Leaves a completed planting with the plants of its first turn: the others are to do again, from every later day. */
export async function splitPlanting(
  current: Pick<Activity, 'id' | 'gardenId' | 'version'>,
  { positions, title, workItems }: FirstTurn,
  requestId: string,
): Promise<void> {
  await call(
    'split_garden_planting',
    {
      p_garden_id: current.gardenId,
      p_activity_id: current.id,
      p_expected_version: current.version,
      p_request_id: requestId,
      p_positions: positions,
      p_title: title,
      p_work_items: workItems,
    },
    { oneRow: true, texts: activityTexts },
  );
}
