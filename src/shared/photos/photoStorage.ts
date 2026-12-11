import { getSupabaseClient } from '../supabase/client';

const bucket = 'garden-note-images';

export async function uploadStagedPhoto(path: string, file: File, stage: () => Promise<boolean>) {
  if (!await stage()) {
    const { error } = await getSupabaseClient().storage.from(bucket).upload(path, file, { contentType: file.type, cacheControl: '0' });
    // The upload can succeed even when the response is lost.
    if (error && !await stage()) throw { code: 'photo-upload' };
  }
  return path;
}

export async function downloadPhoto(path: string) {
  const { data, error } = await getSupabaseClient().storage.from(bucket).download(path, {}, { cache: 'no-store' });
  if (error) throw error;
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
