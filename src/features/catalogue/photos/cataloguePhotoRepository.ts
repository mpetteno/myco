import { uploadStagedPhoto } from '@/shared/photos/photoRepository';
import { getSupabaseClient } from '@/shared/supabase/client';

export function stageCataloguePhoto(imageId: string, file: File): Promise<string> {
  return uploadStagedPhoto(`catalogue/${imageId}`, file, async () => {
    const { data, error } = await getSupabaseClient().rpc('stage_catalogue_photo', { p_photo_id: imageId });
    if (error) throw error;
    return data === true;
  });
}
