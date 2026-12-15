/*
 * The app's error for a refused calendar request: the database's refusal codes become messages
 * here, a failure the app raised keeps its text, and anything else reads as a lost connection.
 * Kept apart from the repository so the UI tests' stand-ins throw the same errors.
 */

import { GardenStorageError, storageError, storageErrorForCode } from '@/shared/errors/gardenErrors';
import type { CodeMessages } from '@/shared/errors/gardenErrors';
import { errorCodes } from '@/shared/supabase/errorCodes';

const taskMessages: CodeMessages = {
  [errorCodes.rowChanged]: 'calendar.conflict',
  [errorCodes.invalidInput]: 'calendar.invalid',
  [errorCodes.checkFailed]: 'calendar.invalid',
  [errorCodes.notAllowed]: 'calendar.noAccess',
  [errorCodes.notFound]: 'calendar.noAccess',
  [errorCodes.bedConflict]: 'history.bedConflict',
};

export function taskError(problem: unknown): GardenStorageError {
  if (problem instanceof GardenStorageError) return problem;
  const refused = storageErrorForCode(problem, taskMessages);
  if (refused) return refused;
  if (problem instanceof Error && !(problem instanceof TypeError)) return new GardenStorageError(problem.message);
  return storageError('calendar.connection');
}
