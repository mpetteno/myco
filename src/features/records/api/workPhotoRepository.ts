/*
 * Reads the photos of a garden's work from garden_work_photos and those of its days from
 * garden_day_photos, uploads one, and changes those of work done earlier through
 * save_garden_work_photos and those of a day through save_garden_day_photos. Photos sent as the work is recorded go with
 * that request instead (activityRepository, recordingRepository, recordedSeedbedRepository). A
 * refusal is the app's error in the words of workPhotoErrors.ts. See docs/activities.md, "Photos".
 */

import { photographedDay } from '@/domain/calendar/workPhotos';
import type { PhotographedWork, WorkPhotos } from '@/domain/calendar/workPhotos';
import { uploadGardenPhoto } from '@/shared/photos/photoRepository';
import { getSupabaseClient } from '@/shared/supabase/client';
import { call } from '@/shared/supabase/database';
import type { Answer } from '@/shared/supabase/database';
import { readAll } from '@/shared/supabase/paging';
import { number, optionalText, text } from '@/shared/supabase/rows';
import type { DatabaseRow } from '@/shared/supabase/rows';

import { workPhotoTexts } from './workPhotoErrors';

/** The paths of the photos of the garden's work in their order, by the id of its activity, record or day. */
export async function loadWorkPhotos(gardenId: string): Promise<WorkPhotos> {
  const client = getSupabaseClient();
  const [ofWork, ofDays] = await Promise.all([
    inShownOrder((from, to) =>
      client
        .from('garden_work_photos')
        .select('photo_path,activity_id,record_id,photo_order')
        .eq('garden_id', gardenId)
        .order('photo_path')
        .range(from, to),
    ),
    inShownOrder((from, to) =>
      client
        .from('garden_day_photos')
        .select('photo_path,day,bed_id,photo_order')
        .eq('garden_id', gardenId)
        .order('photo_path')
        .range(from, to),
    ),
  ]);
  const photos: Record<string, string[]> = {};
  const keep = (id: string, row: DatabaseRow) => (photos[id] ??= []).push(text(row, 'photo_path'));
  for (const row of ofWork) keep(optionalText(row, 'activity_id') ?? text(row, 'record_id'), row);
  for (const row of ofDays) keep(photographedDay(text(row, 'day'), optionalText(row, 'bed_id')).id, row);
  return photos;
}

/** Uploads a photo for work of the garden, and answers its path. */
export const uploadWorkPhoto = (gardenId: string, photoId: string, file: File): Promise<string> =>
  uploadGardenPhoto({ gardenId, photoId }, file, workPhotoTexts);

/** Makes `paths` the photos of the work, or of the day, in that order. `seen` are the photos the person saw on it. */
export async function saveWorkPhotos(
  gardenId: string,
  work: PhotographedWork,
  { seen, paths }: { readonly seen: readonly string[]; readonly paths: readonly string[] },
): Promise<void> {
  if (work.kind === 'day') {
    await call(
      'save_garden_day_photos',
      {
        p_garden_id: gardenId,
        p_day: work.day,
        p_bed_id: work.bedId ?? null,
        p_expected_paths: seen,
        p_photo_paths: paths,
      },
      { texts: workPhotoTexts },
    );
    return;
  }
  await call(
    'save_garden_work_photos',
    {
      p_garden_id: gardenId,
      p_activity_id: work.kind === 'activity' ? work.id : null,
      p_record_id: work.kind === 'record' ? work.id : null,
      p_expected_paths: seen,
      p_photo_paths: paths,
    },
    { texts: workPhotoTexts },
  );
}

// All the rows of a query of photos, in the order the photos are shown.
async function inShownOrder(page: (from: number, to: number) => Answer): Promise<readonly DatabaseRow[]> {
  const rows = await readAll(page, workPhotoTexts);
  return [...rows].sort((a, b) => number(a, 'photo_order') - number(b, 'photo_order'));
}
