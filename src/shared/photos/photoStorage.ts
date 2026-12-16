/*
 * The words for a photo the database no longer accepts (P4631): its upload took too long. A
 * photo the browser could not prepare, or that did not upload, is the app's own error, thrown
 * where it happens (usePhotoDraft.ts, photoRepository.ts).
 */

import type { ErrorTexts } from '@/shared/errors/dataError';
import { errorCodes } from '@/shared/supabase/errorCodes';

/** The words a request that carries a photo adds to its own. */
export const photoTexts: ErrorTexts = {
  [errorCodes.photoUploadExpired]: 'notes.imageExpired',
};
