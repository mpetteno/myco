import { getSupabaseClient } from '../supabase/client';

const notesBucket = 'garden-note-images';
const catalogueBucket = 'catalogue-images';

function bucketForPhoto(path: string) {
  return path.startsWith('catalogue/') ? catalogueBucket : notesBucket;
}

export async function uploadStagedPhoto(path: string, file: File, stage: () => Promise<boolean>) {
  if (!await stage()) {
    const { error } = await getSupabaseClient().storage.from(bucketForPhoto(path))
      .upload(path, file, { contentType: file.type, cacheControl: '0' });
    // The upload can succeed even when the response is lost.
    if (error && !await stage()) throw { code: 'photo-upload' };
  }
  return path;
}

export async function downloadPhoto(path: string) {
  const bucket = bucketForPhoto(path);
  const storage = getSupabaseClient().storage;
  const download = (from: string) => storage.from(from).download(path, {}, { cache: 'no-store' });
  let { data, error } = await download(bucket);
  if (error && bucket === catalogueBucket) {
    // A scheduled move can finish between the new and legacy bucket reads.
    ({ data, error } = await download(notesBucket));
    if (error) ({ data, error } = await download(catalogueBucket));
  }
  if (error) throw error;
  if (!data) throw new Error('Photo download returned no data');
  return data;
}

export function photoError(problem: unknown) {
  const code = problem && typeof problem === 'object' && 'code' in problem ? problem.code : null;
  switch (code) {
    case 'photo-prepare': return 'notes.imagePreparationFailed';
    case 'photo-upload': return 'notes.uploadFailed';
    case 'P4631': return 'notes.imageExpired';
  }
}
