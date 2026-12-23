/*
 * The words for a calendar request the database refused or did not answer: a message for each
 * refusal that says more than the one text of its kind. Kept apart from the
 * repository so the UI tests' stand-ins word their failures the same way.
 */

import type { ErrorTexts } from '@/shared/errors/dataError';
import { errorCodes } from '@/shared/supabase/errorCodes';

/** The words of this area for each refusal. */
export const activityListTexts: ErrorTexts = {
  [errorCodes.invalidInput]: 'activity.invalidDetails',
  [errorCodes.checkFailed]: 'activity.invalidDetails',
  denied: 'error.accessRemoved',
  gone: 'error.accessRemoved',
  [errorCodes.bedConflict]: 'record.bedConflict',
};
