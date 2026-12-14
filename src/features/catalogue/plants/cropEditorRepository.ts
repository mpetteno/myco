// Saves the crop editor in one call to save_crop: the details of the crop or cultivar and every
// changed row, all or nothing. The call names the loaded version of the entry and of its crop.
// See docs/catalogues.md, "Crops, cultivars and reference guidance".

import { catalogueError } from '@/features/catalogue/catalogueErrors';
import { photoError } from '@/shared/photos/photoStorage';
import { getSupabaseClient } from '@/shared/supabase/client';

import { cropChanges, cropDetailsPayload } from './cropEditor';
import type { CropDraft } from './cropEditor';
export async function saveCropEditor(
  cropId: string,
  cultivarId: string | undefined,
  version: number,
  cropVersion: number,
  draft: CropDraft,
  initial: CropDraft,
  photoPath?: string | null,
): Promise<void> {
  // An undefined photo path leaves the cultivar's photo as it is; null removes it.
  const { error } = await getSupabaseClient().rpc('save_crop', {
    p_plant_type_id: cropId,
    p_cultivar_id: cultivarId ?? null,
    p_expected_version: version,
    p_expected_plant_type_version: cropVersion,
    p_details: cropDetailsPayload(draft),
    p_changes: cropChanges(draft, initial, cropId, cultivarId),
    ...(photoPath === undefined ? {} : { p_photo_path: photoPath, p_set_photo: true }),
  });
  if (error) throw photoError(error) ? error : catalogueError(error);
}
