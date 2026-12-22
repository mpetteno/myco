/*
 * Saves the crop editor in one call to save_crop: the details of the crop or cultivar and every
 * changed row, all or nothing. The call names the loaded version of the entry and of its crop.
 * See docs/catalogues.md, "Crops, cultivars and reference guidance".
 */

import { catalogueTexts } from '@/features/catalogue/api/catalogueErrors';
import { cropChanges, cropDetailsPayload } from '@/features/catalogue/plants/utils/cropEditor';
import type { CropDraft } from '@/features/catalogue/plants/utils/cropEditor';
import { photoTexts } from '@/shared/photos/photoStorage';
import { call } from '@/shared/supabase/database';

/** The entry being saved, with the versions it was loaded at. */
export type CropEntry = {
  readonly cropId: string;
  readonly cultivarId?: string;
  readonly entryVersion: number;
  readonly cropVersion: number;
};

/** The edited draft and the draft as it was loaded. */
export type CropEdit = { readonly draft: CropDraft; readonly initialDraft: CropDraft };

export async function saveCropEditor(
  { cropId, cultivarId, entryVersion: version, cropVersion }: CropEntry,
  { draft, initialDraft }: CropEdit,
  photoPath?: string | null,
): Promise<void> {
  // An undefined photo path leaves the cultivar's photo as it is; null removes it.
  await call(
    'save_crop',
    {
      p_crop_id: cropId,
      p_cultivar_id: cultivarId ?? null,
      p_expected_version: version,
      p_expected_crop_version: cropVersion,
      p_details: cropDetailsPayload(draft),
      p_changes: cropChanges(draft, initialDraft, cropId, cultivarId),
      ...(photoPath === undefined ? {} : { p_photo_path: photoPath, p_set_photo: true }),
    },
    // A photo the database no longer accepts keeps its own words.
    { texts: { ...catalogueTexts, ...photoTexts } },
  );
}
