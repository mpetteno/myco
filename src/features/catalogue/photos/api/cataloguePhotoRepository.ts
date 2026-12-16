/*
 * Uploads a cultivar or product photo to catalogue/<photo id>, after stage_catalogue_photo has
 * reserved that path for the administrator. The photo is attached only when the entry that
 * names it is saved. See docs/catalogues.md, "Cultivar and product photos".
 */

import { catalogueTexts } from '@/features/catalogue/api/catalogueErrors';
import type { ErrorTexts } from '@/shared/errors/dataError';
import { uploadStagedPhoto } from '@/shared/photos/photoRepository';
import { photoTexts } from '@/shared/photos/photoStorage';
import { call } from '@/shared/supabase/database';

export function stageCataloguePhoto(
  imageId: string,
  file: File,
  texts: ErrorTexts = { ...catalogueTexts, ...photoTexts },
): Promise<string> {
  return uploadStagedPhoto(
    `catalogue/${imageId}`,
    file,
    async () => (await call('stage_catalogue_photo', { p_photo_id: imageId }, { texts })) === true,
  );
}
