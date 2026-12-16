/*
 * The words for a garden request the database refused or did not answer: the general ones, and
 * those of deleting, renaming, relocating and sharing. A code outside a table reads as a lost
 * connection. See docs/database.md, "Error codes".
 */

import type { ErrorTexts } from '@/shared/errors/dataError';
import { errorCodes } from '@/shared/supabase/errorCodes';

/** The words every garden request shares. */
export const gardenTexts: ErrorTexts = {
  [errorCodes.notAllowed]: 'editor.permission',
  [errorCodes.checkFailed]: 'editor.invalidStorage',
  offline: 'editor.connection',
};

/** Deleting a garden: only its owner may, and only the version that was loaded. */
export const gardenDeleteTexts: ErrorTexts = {
  ...gardenTexts,
  [errorCodes.rowChanged]: 'editor.deleteConflict',
  [errorCodes.notAllowed]: 'editor.deleteOwner',
};

/** Renaming a garden. */
export const gardenNameTexts: ErrorTexts = {
  ...gardenTexts,
  [errorCodes.rowChanged]: 'editor.gardenConflict',
  [errorCodes.notAllowed]: 'editor.settingsOwner',
  [errorCodes.notFound]: 'editor.gardenGone',
};

/** Moving a garden to another place. */
export const gardenLocationTexts: ErrorTexts = {
  ...gardenNameTexts,
  [errorCodes.rowChanged]: 'editor.locationConflict',
};

/** Listing, adding and removing the editors of a garden. */
export const sharingTexts: ErrorTexts = {
  ...gardenTexts,
  [errorCodes.notFound]: 'editor.unknownEmail',
  [errorCodes.invalidInput]: 'editor.ownerEmail',
  [errorCodes.notAllowed]: 'editor.sharingPermission',
};
