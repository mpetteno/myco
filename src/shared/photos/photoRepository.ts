import { getSupabaseClient } from '@/shared/supabase/client';

import { PHOTO_UPLOAD_FAILED } from './photoStorage';

const notesBucket = 'garden-note-images';
const catalogueBucket = 'catalogue-images';

function bucketForPhoto(path: string) {
  return path.startsWith('catalogue/') ? catalogueBucket : notesBucket;
}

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
