/*
 * A chosen photo made ready for its upload, for the drafts of one photo or of several: a photo the
 * browser cannot prepare fails with words for the person. See preparePhoto.ts for how it shrinks.
 */

import { dataError } from '@/shared/errors/dataError';

import { preparePhoto } from './preparePhoto';

/** The photo prepared for its upload; one the browser cannot prepare is the app's error, in its own words. */
export async function preparedPhoto(file: File): Promise<File> {
  try {
    return await preparePhoto(file);
  } catch {
    throw dataError('photo.preparationFailed');
  }
}
