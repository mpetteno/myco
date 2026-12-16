/*
 * The words for a calendar request the database refused or did not answer: a message for each
 * refusal code, and any other failure reads as a lost connection. Kept apart from the
 * repository so the UI tests' stand-ins word their failures the same way.
 */

import type { ErrorTexts } from '@/shared/errors/dataError';
import { errorCodes } from '@/shared/supabase/errorCodes';

/** The words of this area for each refusal, and for a lost connection. */
export const taskTexts: ErrorTexts = {
  [errorCodes.rowChanged]: 'calendar.conflict',
  [errorCodes.invalidInput]: 'calendar.invalid',
  [errorCodes.checkFailed]: 'calendar.invalid',
  [errorCodes.notAllowed]: 'calendar.noAccess',
  [errorCodes.notFound]: 'calendar.noAccess',
  [errorCodes.bedConflict]: 'history.bedConflict',
  offline: 'calendar.connection',
};
