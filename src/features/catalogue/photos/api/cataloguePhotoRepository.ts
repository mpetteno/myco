/*
 * Uploads a cultivar or product photo to catalogue/<photo id>, after stage_catalogue_photo has
 * reserved that path for the administrator. The photo is attached only when the entry that
 * names it is saved. See docs/catalogues.md, "Cultivar and product photos".
 */

import { uploadStagedPhoto } from '@/shared/photos/photoRepository';
import { getSupabaseClient } from '@/shared/supabase/client';

export function stageCataloguePhoto(imageId: string, file: File): Promise<string> {
  return uploadStagedPhoto(`catalogue/${imageId}`, file, async () => {
    const { data, error } = await getSupabaseClient().rpc('stage_catalogue_photo', { p_photo_id: imageId });
    if (error) throw error;
    return data === true;
  });
}
