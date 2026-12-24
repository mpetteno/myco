/*
 * The words for a garden export or import the database refused. What a file holds is checked in
 * the browser first, so a refusal of its rows means that the file was changed by hand. See
 * docs/database.md, "Error codes".
 */

import type { ErrorTexts } from '@/shared/errors/dataError';
import { otherwise } from '@/shared/errors/dataError';
import { errorCodes } from '@/shared/supabase/errorCodes';

/** Exporting a garden: its owner and its editors may. */
export const gardenExportTexts: ErrorTexts = {
  denied: 'error.accessRemoved',
  [errorCodes.timedOut]: 'gardenTransfer.exportTooLarge',
};

/** Importing a garden, once its photos are there. */
export const gardenImportTexts: ErrorTexts = {
  ...otherwise('gardenTransfer.damaged'),
  // A sign-in that ended, or an answer that is not the database's, says nothing about the file.
  denied: 'error.unknown',
  unknown: 'error.unknown',
  [errorCodes.timedOut]: 'gardenTransfer.tooLarge',
  [errorCodes.photoUploadExpired]: 'gardenTransfer.photosExpired',
};
