/*
 * Deletes planned or cancelled work for good, through delete_garden_activity. It names the version
 * of the activity the person saw, so one that changed or was done meanwhile is refused; one already
 * gone answers as deleted, so a retry is safe. Work that is done is taken back instead, by
 * completedActivityRepository. See docs/activities.md, "Delete planned work".
 */

import type { Activity } from '@/domain/activities/activities';
import { call } from '@/shared/supabase/database';

import { activityTexts } from './activityErrors';

/** Deletes a planned or cancelled activity, whether or not its draft is still there. */
export async function deleteActivity(current: Pick<Activity, 'id' | 'gardenId' | 'version'>): Promise<void> {
  await call(
    'delete_garden_activity',
    { p_garden_id: current.gardenId, p_activity_id: current.id, p_expected_version: current.version },
    { texts: activityTexts },
  );
}
