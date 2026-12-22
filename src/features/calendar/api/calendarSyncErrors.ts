/*
 * The words for a calendar feed request that failed. A feed changed since it was loaded says so,
 * and the sheet reads it again; a garden that is gone, or no longer open to the person, reads as
 * the garden's other requests do; a lost connection reads as everywhere; anything else says the
 * feed could not be loaded or changed. Kept apart from the repository so the UI tests' stand-in
 * words its failures the same way.
 */

import { otherwise } from '@/shared/errors/dataError';
import type { ErrorTexts } from '@/shared/errors/dataError';

/** Reading or changing a garden's feed. */
export const calendarSyncTexts: ErrorTexts = {
  ...otherwise('calendarSync.error'),
  conflict: 'calendarSync.changed',
  denied: 'error.accessRemoved',
};
