/*
 * The message for each code the database refuses a mulch-material request with. A lost
 * connection and any other code read as the one text of their kind. See docs/database.md,
 * "Error codes".
 */

import type { ErrorTexts } from '@/shared/errors/dataError';
import { errorCodes } from '@/shared/supabase/errorCodes';

/** The words of the mulch catalogue for each refusal. */
export const mulchTexts: ErrorTexts = {
  [errorCodes.notAllowed]: 'translation.errorAdmin',
  [errorCodes.duplicate]: 'mulch.duplicateMaterial',
  [errorCodes.checkFailed]: 'mulch.invalidMaterial',
  [errorCodes.textTooLong]: 'mulch.invalidMaterial',
};
