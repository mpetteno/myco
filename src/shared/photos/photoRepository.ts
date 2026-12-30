/*
 * Uploads and downloads the photos of gardens (their notes and work) and of catalogue entries in Supabase Storage. The path
 * names the bucket: 'catalogue/…' is in catalogue-images, any other path in garden-note-images,
 * as in the database and the cleanup-photos function. The caller stages the path in the database
 * first, so a retry after a lost answer does not upload twice. See docs/database.md, "Photos".
 */

import { dataError, dataErrorOfKind, toDataError } from '@/shared/errors/dataError';
import type { ErrorTexts } from '@/shared/errors/dataError';
import { getSupabaseClient } from '@/shared/supabase/client';
import { call, resultOf } from '@/shared/supabase/database';

const gardenBucket = 'garden-note-images';

const catalogueBucket = 'catalogue-images';

/** `stage` records the path and says whether its file is already stored. A failed upload says so in its own words. */
export async function uploadStagedPhoto(path: string, file: File, stage: () => Promise<boolean>): Promise<string> {
  if (await stage()) return path;
  const upload = getSupabaseClient()
    .storage.from(bucketForPhoto(path))
    .upload(path, file, { contentType: file.type, cacheControl: '0' });
  try {
    await resultOf(upload);
  } catch (problem) {
    // The upload can succeed even when the response is lost.
    if (!(await stage())) throw dataError('photo.uploadFailed', { kind: toDataError(problem).kind });
  }
  return path;
}

/** Uploads a photo for a note or for work of the garden, which names its path once it is saved. */
export const uploadGardenPhoto = (
  { gardenId, photoId }: { readonly gardenId: string; readonly photoId: string },
  file: File,
  texts: ErrorTexts,
): Promise<string> =>
  uploadStagedPhoto(
    `${gardenId}/${photoId}`,
    file,
    async () => (await call('stage_note_photo', { p_garden_id: gardenId, p_photo_id: photoId }, { texts })) === true,
  );

export async function downloadPhoto(path: string): Promise<Blob> {
  const photo = await resultOf(
    getSupabaseClient().storage.from(bucketForPhoto(path)).download(path, {}, { cache: 'no-store' }),
  );
  if (!photo) throw dataErrorOfKind('gone');
  return photo;
}

function bucketForPhoto(path: string) {
  return path.startsWith('catalogue/') ? catalogueBucket : gardenBucket;
}
