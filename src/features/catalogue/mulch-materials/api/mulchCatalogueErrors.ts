/*
 * The message for each code the database refuses a mulch-material request with. A failure with
 * any other code, or none, reads as a lost connection. See docs/database.md, "Error codes".
 */

import { toDataError } from '@/shared/errors/dataError';
import type { DataError, ErrorTexts } from '@/shared/errors/dataError';
import { errorCodes } from '@/shared/supabase/errorCodes';

/** The words of the mulch catalogue for each refusal, and for a lost connection. */
export const mulchTexts: ErrorTexts = {
  [errorCodes.notAllowed]: 'translation.errorAdmin',
  [errorCodes.duplicate]: 'mulch.duplicateMaterial',
  [errorCodes.checkFailed]: 'mulch.invalidMaterial',
  [errorCodes.textTooLong]: 'mulch.invalidMaterial',
  offline: 'mulch.catalogueConnection',
};

export function mulchCatalogueError(problem: unknown): DataError {
  return toDataError(problem, mulchTexts);
}
