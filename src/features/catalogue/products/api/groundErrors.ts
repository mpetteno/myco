/*
 * The message for a product, category or preparation rate the database did not save. A code
 * without a message of its own reads as a conflict: the entry or the caller's access changed;
 * an error with no code (the request never reached the database) as a connection failure.
 * See docs/database.md, "Error codes".
 */

import { GardenStorageError, messageForCode } from '@/shared/errors/gardenErrors';
import type { CodeMessages } from '@/shared/errors/gardenErrors';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { photoError } from '@/shared/photos/photoStorage';
import { errorCodeOf, errorCodes } from '@/shared/supabase/errorCodes';

const productMessages: CodeMessages = {
  [errorCodes.duplicate]: 'ground.invalid',
  [errorCodes.checkFailed]: 'ground.invalid',
};

const rateMessages: CodeMessages = { [errorCodes.duplicate]: 'phase.duplicateRate' };

/** The message for a product or category the database did not save. */
export function groundSaveError(problem: unknown): TranslationKey {
  return photoError(problem) ?? messageForCode(problem, productMessages) ?? otherFailure(problem);
}

/** The message for a preparation rate the database did not save. */
export function rateSaveError(problem: unknown): TranslationKey {
  return messageForCode(problem, rateMessages) ?? otherFailure(problem);
}

// A failure the repository named itself, a refusal with no message of its own, or no answer.
function otherFailure(problem: unknown): TranslationKey {
  if (problem instanceof GardenStorageError && problem.translationKey) return problem.translationKey;
  return errorCodeOf(problem) ? 'ground.conflict' : 'ground.connection';
}
