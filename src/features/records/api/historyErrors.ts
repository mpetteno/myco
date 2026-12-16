/*
 * The words for a history request the database refused or did not answer: a message for each
 * refusal code, and any other failure reads as a lost connection. Kept apart from the
 * repositories so the UI tests' stand-ins word their failures the same way.
 * See docs/database.md, "Planning and history".
 */

import type { ErrorTexts } from '@/shared/errors/dataError';
import { errorCodes } from '@/shared/supabase/errorCodes';

/** The words of this area for each refusal, and for a lost connection. */
export const historyTexts: ErrorTexts = {
  [errorCodes.notAllowed]: 'history.accessRemoved',
  [errorCodes.notFound]: 'history.accessRemoved',
  [errorCodes.rowChanged]: 'history.conflict',
  [errorCodes.seedbedBalanceExceeded]: 'seedbed.balanceExceeded',
  [errorCodes.bedConflict]: 'history.bedConflict',
  [errorCodes.recordDateInFuture]: 'timeline.workFutureDate',
  [errorCodes.invalidInput]: 'history.invalid',
  [errorCodes.checkFailed]: 'history.invalid',
  offline: 'history.connection',
};
