import { getSupabaseClient } from '../../shared/supabase/client';
import { photoError } from '../../shared/photos/photoStorage';
import { catalogueError } from './catalogueErrors';
import { cropChanges, cropDetailsPayload } from './cropEditor';
import type { CropDraft } from './cropEditor';
export async function saveCropEditor(cropId: string, cultivarId: string | undefined, version: number, cropVersion: number, draft: CropDraft, initial: CropDraft, photoPath?: string | null) {
  const { error } = await getSupabaseClient().rpc(photoPath === undefined ? 'myco_save_crop_editor' : 'myco_save_cultivar_editor_photo', {
    crop_id: cropId, cultivar_id: cultivarId ?? null, expected_version: version, expected_crop_version: cropVersion,
    details: cropDetailsPayload(draft), changes: cropChanges(draft, initial, cropId, cultivarId),
    ...(photoPath === undefined ? {} : { p_photo_path: photoPath }),
  });
  if (error) throw photoError(error) ? error : catalogueError(error);
}
