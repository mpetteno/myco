import { getSupabaseClient } from '@/shared/supabase/client';

const notesBucket = 'garden-note-images';
const catalogueBucket = 'catalogue-images';

function bucketForPhoto(path: string) {
  return path.startsWith('catalogue/') ? catalogueBucket : notesBucket;
}

export async function uploadStagedPhoto(path: string, file: File, stage: () => Promise<boolean>) {
  if (!(await stage())) {
    const { error } = await getSupabaseClient()
      .storage.from(bucketForPhoto(path))
      .upload(path, file, { contentType: file.type, cacheControl: '0' });
    // The upload can succeed even when the response is lost.
    if (error && !(await stage())) throw { code: 'photo-upload' };
  }
  return path;
}

export async function downloadPhoto(path: string) {
  const { data, error } = await getSupabaseClient()
    .storage.from(bucketForPhoto(path))
    .download(path, {}, { cache: 'no-store' });
  if (error) throw error;
  if (!data) throw new Error('Photo download returned no data');
  return data;
}
