/*
 * The words for a garden request the database refused: the general ones, and those of deleting,
 * of renaming or relocating, and of sharing. Each table holds what says more than the one text
 * of its kind: who may do it, or what to check. See docs/database.md, "Error codes".
 */

import type { ErrorTexts } from '@/shared/errors/dataError';
import { errorCodes } from '@/shared/supabase/errorCodes';

/** The words every garden request shares: a garden the person may not read reads as access removed. */
export const gardenTexts: ErrorTexts = {
  [errorCodes.checkFailed]: 'editor.invalidStorage',
  denied: 'error.accessRemoved',
};

/**
 * Creating a garden. The app checks the name and the size as the database does, so a refused
 * check is the region: one the planting calendar does not cover.
 */
export const gardenCreateTexts: ErrorTexts = {
  ...gardenTexts,
  [errorCodes.checkFailed]: 'location.notCovered',
};

/** Deleting a garden: only its owner may. */
export const gardenDeleteTexts: ErrorTexts = {
  ...gardenTexts,
  [errorCodes.notAllowed]: 'editor.deleteOwner',
};

/** Renaming a garden, or moving it to another place: only its owner may. */
export const gardenSettingsTexts: ErrorTexts = {
  ...gardenTexts,
  [errorCodes.notAllowed]: 'editor.settingsOwner',
  [errorCodes.notFound]: 'editor.gardenGone',
};

/** Moving a garden to another region: as creating one, a refused check is the region. */
export const gardenLocationTexts: ErrorTexts = {
  ...gardenSettingsTexts,
  [errorCodes.checkFailed]: 'location.notCovered',
};

/** Listing, adding and removing the editors of a garden. */
export const sharingTexts: ErrorTexts = {
  ...gardenTexts,
  [errorCodes.notFound]: 'editor.unknownEmail',
  [errorCodes.invalidInput]: 'editor.ownerEmail',
  [errorCodes.notAllowed]: 'editor.sharingPermission',
};
