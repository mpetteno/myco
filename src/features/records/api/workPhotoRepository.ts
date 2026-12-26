/*
 * Reads the photos of a garden's work from garden_work_photos, uploads one, and gives work done
 * earlier its photo through save_garden_work_photo. A photo sent as the work is recorded goes with
 * that request instead (activityRepository, recordingRepository, recordedSeedbedRepository). A
 * refusal is the app's error in the words of workPhotoErrors.ts. See docs/activities.md, "Photos".
 */

import type { PhotographedWork, WorkPhotos } from '@/domain/calendar/workPhotos';
import { uploadGardenPhoto } from '@/shared/photos/photoRepository';
import { getSupabaseClient } from '@/shared/supabase/client';
import { call } from '@/shared/supabase/database';
import { readAll } from '@/shared/supabase/paging';
import { optionalText, text } from '@/shared/supabase/rows';

import { workPhotoTexts } from './workPhotoErrors';

/** The path of every photo of the garden's work, by the id of its activity or record. */
export async function loadWorkPhotos(gardenId: string): Promise<WorkPhotos> {
  const rows = await readAll(
    (from, to) =>
      getSupabaseClient()
        .from('garden_work_photos')
        .select('photo_path,activity_id,record_id')
        .eq('garden_id', gardenId)
        .order('photo_path')
        .range(from, to),
    workPhotoTexts,
  );
  return Object.fromEntries(
    rows.map((row) => [optionalText(row, 'activity_id') ?? text(row, 'record_id'), text(row, 'photo_path')]),
  );
}

/** Uploads a photo for work of the garden, and answers its path. */
export const uploadWorkPhoto = (gardenId: string, photoId: string, file: File): Promise<string> =>
  uploadGardenPhoto({ gardenId, photoId }, file, workPhotoTexts);

/** Gives the work this photo, or none. `seen` is the photo the person saw on it. */
export async function saveWorkPhoto(
  gardenId: string,
  work: PhotographedWork,
  { seen, path }: { readonly seen: string | null; readonly path: string | null },
): Promise<void> {
  await call(
    'save_garden_work_photo',
    {
      p_garden_id: gardenId,
      p_activity_id: work.kind === 'activity' ? work.id : null,
      p_record_id: work.kind === 'record' ? work.id : null,
      p_expected_path: seen,
      p_photo_path: path,
    },
    { texts: workPhotoTexts },
  );
}
