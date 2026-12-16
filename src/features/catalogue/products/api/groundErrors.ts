/*
 * The words for a product or category the database did not save. A code without a message of
 * its own reads as a conflict: the entry or the caller's access changed. No answer reads as a
 * connection failure. See docs/database.md, "Error codes".
 */

import type { ErrorTexts } from '@/shared/errors/dataError';
import { photoTexts } from '@/shared/photos/photoStorage';
import { errorCodes } from '@/shared/supabase/errorCodes';

/**
 * The words of a product or category save: its own for a photo, a duplicate and a failed check,
 * the conflict text for any other refusal and for a save that no row answers, and the lost
 * connection for no answer.
 */
export const productSaveTexts: ErrorTexts = {
  ...photoTexts,
  [errorCodes.duplicate]: 'ground.invalid',
  [errorCodes.checkFailed]: 'ground.invalid',
  denied: 'ground.conflict',
  gone: 'ground.conflict',
  conflict: 'ground.conflict',
  invalid: 'ground.conflict',
  refused: 'ground.conflict',
  unknown: 'ground.conflict',
  offline: 'ground.connection',
};
