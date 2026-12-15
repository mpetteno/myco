/*
 * Uploads and downloads the photos of notes and catalogue entries in Supabase Storage. The path
 * names the bucket: 'catalogue/…' is in catalogue-images, any other path in garden-note-images,
 * as in the database and the cleanup-photos function. The caller stages the path in the database
 * first, so a retry after a lost answer does not upload twice. See docs/database.md, "Photos".
 */

import { getSupabaseClient } from '@/shared/supabase/client';

import { PHOTO_UPLOAD_FAILED } from './photoStorage';

const notesBucket = 'garden-note-images';

const catalogueBucket = 'catalogue-images';

/** `stage` records the path and says whether its file is already stored. Throws { code: PHOTO_UPLOAD_FAILED }. */
export async function uploadStagedPhoto(path: string, file: File, stage: () => Promise<boolean>): Promise<string> {
  if (!(await stage())) {
    const { error } = await getSupabaseClient()
      .storage.from(bucketForPhoto(path))
      .upload(path, file, { contentType: file.type, cacheControl: '0' });
    // The upload can succeed even when the response is lost.
    if (error && !(await stage())) throw { code: PHOTO_UPLOAD_FAILED };
  }
  return path;
}

export async function downloadPhoto(path: string): Promise<Blob> {
  const { data, error } = await getSupabaseClient()
    .storage.from(bucketForPhoto(path))
    .download(path, {}, { cache: 'no-store' });
  if (error) throw error;
  if (!data) throw new Error('Photo download returned no data');
  return data;
}

function bucketForPhoto(path: string) {
  return path.startsWith('catalogue/') ? catalogueBucket : notesBucket;
}
