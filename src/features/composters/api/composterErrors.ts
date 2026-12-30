/*
 * The words for a fill level that did not load or save. A lost connection and a reading someone
 * else recorded first read as everywhere; any other failure says which of the two did not work.
 * Kept apart from the repository so the UI tests' stand-ins word their failures the same way.
 */

import { otherwise } from '@/shared/errors/dataError';
import type { ErrorTexts } from '@/shared/errors/dataError';

/** Reading the fill levels of a composter. */
export const fillLoadTexts: ErrorTexts = otherwise('composter.loadFailed');

/** Recording a fill level. */
export const fillSaveTexts: ErrorTexts = otherwise('composter.saveFailed');
