/*
 * The message for each code the database refuses a mulch-material request with. A failure with
 * any other code, or none, reads as a lost connection. See docs/database.md, "Error codes".
 */

import { GardenStorageError, storageError, storageErrorForCode } from '@/shared/errors/gardenErrors';
import type { CodeMessages } from '@/shared/errors/gardenErrors';
import { errorCodes } from '@/shared/supabase/errorCodes';

const mulchMessages: CodeMessages = {
  [errorCodes.notAllowed]: 'translation.errorAdmin',
  [errorCodes.duplicate]: 'mulch.duplicateMaterial',
  [errorCodes.checkFailed]: 'mulch.invalidMaterial',
  [errorCodes.textTooLong]: 'mulch.invalidMaterial',
};

export function mulchCatalogueError(problem: unknown): GardenStorageError {
  if (problem instanceof GardenStorageError) return problem;
  return storageErrorForCode(problem, mulchMessages) ?? storageError('mulch.catalogueConnection');
}
