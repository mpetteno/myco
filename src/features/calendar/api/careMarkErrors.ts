/*
 * The words for a request about care put aside that failed: a garden that is gone, or no longer
 * open to the person, reads as the garden's other requests do; a lost connection reads as
 * everywhere; anything else says the care could not be put aside. Kept apart from the repository
 * so the UI tests' stand-in words its failures the same way.
 */

import { otherwise } from '@/shared/errors/dataError';
import type { ErrorTexts } from '@/shared/errors/dataError';

/** Reading, setting or taking back the care a garden puts aside. */
export const careMarkTexts: ErrorTexts = { ...otherwise('care.markError'), denied: 'error.accessRemoved' };
