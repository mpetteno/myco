/*
 * The message for each code the database refuses a catalogue request with: not an administrator,
 * a stale version, a duplicate, a broken reference or an invalid field. A failure with any other
 * code, or none, reads as a lost connection. See docs/database.md, "Error codes".
 */

import { GardenStorageError, storageError, storageErrorText, storageErrorForCode } from '@/shared/errors/gardenErrors';
import type { CodeMessages } from '@/shared/errors/gardenErrors';
import type { Translator } from '@/shared/i18n/i18n';
import { english } from '@/shared/i18n/i18n';
import { errorCodes } from '@/shared/supabase/errorCodes';

const catalogueMessages: CodeMessages = {
  [errorCodes.notAllowed]: 'translation.errorAdmin',
  [errorCodes.rowChanged]: 'translation.errorStale',
  [errorCodes.duplicate]: 'translation.errorDuplicate',
  [errorCodes.brokenReference]: 'translation.errorReference',
  [errorCodes.checkFailed]: 'translation.errorFields',
  [errorCodes.numberOutOfRange]: 'translation.errorFields',
};

export function catalogueError(problem: unknown): GardenStorageError {
  if (problem instanceof GardenStorageError) return problem;
  return storageErrorForCode(problem, catalogueMessages) ?? storageError('translation.errorConnection');
}

export function catalogueErrorMessage(problem: unknown, t: Translator = english): string {
  const error = catalogueError(problem);
  return storageErrorText(error, t);
}
