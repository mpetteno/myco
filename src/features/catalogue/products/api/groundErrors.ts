/*
 * The message for a product, category or preparation rate the database did not save. A code
 * without a message of its own reads as a conflict: the entry or the caller's access changed;
 * an error with no code (the request never reached the database) as a connection failure.
 * See docs/database.md, "Error codes".
 */

import { DataError, messageForCode } from '@/shared/errors/dataError';
import type { ErrorTexts } from '@/shared/errors/dataError';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { photoError, photoTexts } from '@/shared/photos/photoStorage';
import { errorCodeOf, errorCodes } from '@/shared/supabase/errorCodes';

const productMessages: ErrorTexts = {
  [errorCodes.duplicate]: 'ground.invalid',
  [errorCodes.checkFailed]: 'ground.invalid',
};

/**
 * The words of a product or category save, as groundSaveError chooses them for a failure the
 * database reports: its own for a photo, a duplicate and a failed check, the conflict text for
 * any other refusal and for a save that no row answers, and the lost connection for no answer.
 */
export const productSaveTexts: ErrorTexts = {
  ...photoTexts,
  ...productMessages,
  denied: 'ground.conflict',
  gone: 'ground.conflict',
  conflict: 'ground.conflict',
  invalid: 'ground.conflict',
  refused: 'ground.conflict',
  unknown: 'ground.conflict',
  offline: 'ground.connection',
};

/** The message for a product or category the database did not save. */
export function groundSaveError(problem: unknown): TranslationKey {
  return photoError(problem) ?? messageForCode(problem, productMessages) ?? otherFailure(problem);
}

// A failure the repository named itself, a refusal with no message of its own, or no answer.
function otherFailure(problem: unknown): TranslationKey {
  if (problem instanceof DataError && problem.messageKey) return problem.messageKey;
  return errorCodeOf(problem) ? 'ground.conflict' : 'ground.connection';
}
