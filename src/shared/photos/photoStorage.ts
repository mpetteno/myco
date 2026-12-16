/*
 * What can go wrong with a photo, and the message for each: the browser could not prepare it,
 * the upload failed, or the database no longer accepts the upload (P4631). The first two are
 * the app's own codes, thrown as { code } in the shape of a database refusal, so one table
 * reads all three.
 */

import { messageForCode } from '@/shared/errors/dataError';
import type { ErrorTexts } from '@/shared/errors/dataError';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { errorCodes } from '@/shared/supabase/errorCodes';

/** The codes the app itself gives a photo that could not be prepared or uploaded. */
export const PHOTO_PREPARE_FAILED = 'photo-prepare';
export const PHOTO_UPLOAD_FAILED = 'photo-upload';

/** The words for each photo failure. */
export const photoTexts: ErrorTexts = {
  [PHOTO_PREPARE_FAILED]: 'notes.imagePreparationFailed',
  [PHOTO_UPLOAD_FAILED]: 'notes.uploadFailed',
  [errorCodes.photoUploadExpired]: 'notes.imageExpired',
};

/** The message for a photo failure, whichever storage provider raised it. */
export function photoError(problem: unknown): TranslationKey | undefined {
  return messageForCode(problem, photoTexts);
}
