/*
 * The words for a request about the photo of recorded work that the database refused: the photo
 * was changed by someone else, or the work is gone. Kept apart from the repository so the UI
 * tests' stand-ins word their failures the same way.
 */

import { otherwise } from '@/shared/errors/dataError';
import type { ErrorTexts } from '@/shared/errors/dataError';
import { photoTexts } from '@/shared/photos/photoErrors';
import { errorCodes } from '@/shared/supabase/errorCodes';

/** Reading, uploading and saving the photo of recorded work. */
export const workPhotoTexts: ErrorTexts = {
  ...otherwise('photo.saveFailed'),
  ...photoTexts,
  [errorCodes.rowChanged]: 'photo.changedElsewhere',
  [errorCodes.notFound]: 'photo.workGone',
  denied: 'error.accessRemoved',
};
