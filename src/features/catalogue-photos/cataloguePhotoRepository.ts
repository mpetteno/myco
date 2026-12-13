import { getSupabaseClient } from '../../shared/supabase/client';
import { uploadStagedPhoto } from '../../shared/photos/photoRepository';

export function stageCataloguePhoto(imageId: string, file: File) {
  return uploadStagedPhoto(`catalogue/${imageId}`, file, async () => {
    const { data, error } = await getSupabaseClient().rpc('stage_catalogue_photo', { p_photo_id: imageId });
    if (error) throw error;
    return data === true;
  });
}
