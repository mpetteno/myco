/*
 * The words for a history request the database refused or did not answer: a message for each
 * refusal that says more than the one text of its kind. Kept apart from the
 * repositories so the UI tests' stand-ins word their failures the same way.
 * See docs/database.md, "Planning and history".
 */

import type { ErrorTexts } from '@/shared/errors/dataError';
import { errorCodes } from '@/shared/supabase/errorCodes';

/** The words of this area for each refusal. */
export const recordTexts: ErrorTexts = {
  denied: 'error.accessRemoved',
  gone: 'error.accessRemoved',
  [errorCodes.seedbedBalanceExceeded]: 'seedbed.balanceExceeded',
  [errorCodes.bedConflict]: 'record.bedConflict',
  [errorCodes.recordDateInFuture]: 'activity.futureDate',
  [errorCodes.invalidInput]: 'record.invalid',
  [errorCodes.checkFailed]: 'record.invalid',
};
