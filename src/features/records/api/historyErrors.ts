/*
 * The app's error for a refused history request: the database's refusal codes become messages
 * here, and any other failure reads as a lost connection. Kept apart from the repositories so
 * the UI tests' stand-ins throw the same errors. See docs/database.md, "Planning and history".
 */

import { toDataError } from '@/shared/errors/dataError';
import type { DataError, ErrorTexts } from '@/shared/errors/dataError';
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

export function historyError(problem: unknown): DataError {
  return toDataError(problem, historyTexts);
}
