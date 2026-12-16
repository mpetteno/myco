/*
 * The app's error for a refused history request: the database's refusal codes become messages
 * here, and any other failure reads as a lost connection. Kept apart from the repositories so
 * the UI tests' stand-ins throw the same errors. See docs/database.md, "Planning and history".
 */

import { GardenStorageError, storageError, storageErrorForCode } from '@/shared/errors/gardenErrors';
import type { CodeMessages } from '@/shared/errors/gardenErrors';
import { errorCodes } from '@/shared/supabase/errorCodes';

const historyMessages: CodeMessages = {
  [errorCodes.notAllowed]: 'history.accessRemoved',
  [errorCodes.notFound]: 'history.accessRemoved',
  [errorCodes.rowChanged]: 'history.conflict',
  [errorCodes.seedbedBalanceExceeded]: 'seedbed.balanceExceeded',
  [errorCodes.bedConflict]: 'history.bedConflict',
  [errorCodes.recordDateInFuture]: 'timeline.workFutureDate',
  [errorCodes.invalidInput]: 'history.invalid',
  [errorCodes.checkFailed]: 'history.invalid',
};

export function historyError(problem: unknown): GardenStorageError {
  if (problem instanceof GardenStorageError) return problem;
  return storageErrorForCode(problem, historyMessages) ?? storageError('history.connection');
}
