/*
 * The words for a calendar feed request that failed. A feed another device replaced and a
 * person who is no longer the garden's owner each say so; a lost connection reads as
 * everywhere; anything else says the feed could not be loaded or changed. Kept apart from the
 * repository so the UI tests' stand-in words its failures the same way.
 */

import { otherwise } from '@/shared/errors/dataError';
import type { ErrorTexts } from '@/shared/errors/dataError';

/** Reading or changing a garden's feed. */
export const calendarSyncTexts: ErrorTexts = {
  ...otherwise('calendarSync.error'),
  conflict: 'calendarSync.replaced',
  denied: 'calendarSync.notOwner',
};
