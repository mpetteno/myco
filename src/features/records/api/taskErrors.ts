/*
 * The app's error for a refused calendar request: the database's refusal codes become messages
 * here, a failure the app raised keeps its text, and anything else reads as a lost connection.
 * Kept apart from the repository so the UI tests' stand-ins throw the same errors.
 */

import { toDataError } from '@/shared/errors/dataError';
import type { DataError, ErrorTexts } from '@/shared/errors/dataError';
import { errorCodes } from '@/shared/supabase/errorCodes';

const taskMessages: ErrorTexts = {
  [errorCodes.rowChanged]: 'calendar.conflict',
  [errorCodes.invalidInput]: 'calendar.invalid',
  [errorCodes.checkFailed]: 'calendar.invalid',
  [errorCodes.notAllowed]: 'calendar.noAccess',
  [errorCodes.notFound]: 'calendar.noAccess',
  [errorCodes.bedConflict]: 'history.bedConflict',
  offline: 'calendar.connection',
};

export function taskError(problem: unknown): DataError {
  // Only the app's own errors keep their text; any other error reads as a lost connection.
  return toDataError(problem, taskMessages);
}
