/*
 * The words for a product or category the database did not save: its own for a photo, a
 * duplicate and a failed check, and the administrators' text when the caller may not write. A
 * save that no row answers is a conflict: the entry changed, or the caller may no longer edit
 * it. See docs/database.md, "Error codes".
 */

import type { ErrorTexts } from '@/shared/errors/dataError';
import { photoTexts } from '@/shared/photos/photoStorage';
import { errorCodes } from '@/shared/supabase/errorCodes';

/** The words of a product or category save. */
export const productSaveTexts: ErrorTexts = {
  ...photoTexts,
  [errorCodes.notAllowed]: 'translation.errorAdmin',
  [errorCodes.duplicate]: 'product.invalid',
  [errorCodes.checkFailed]: 'product.invalid',
  conflict: 'catalogue.saveConflict',
};
