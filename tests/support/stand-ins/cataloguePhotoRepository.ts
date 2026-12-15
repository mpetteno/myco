/*
 * The stand-in for cataloguePhotoRepository in the UI tests: a staged photo is logged in
 * `photos` and gets the path the real repository would give it.
 */

import type * as Real from '@/features/catalogue/photos/api/cataloguePhotoRepository';

import { logTo, standsInFor } from './fixture';

export const stageCataloguePhoto: typeof Real.stageCataloguePhoto = async (id, file) => {
  logTo('photos', { id, type: file.type });
  return `catalogue/${id}`;
};

standsInFor<typeof Real>({ stageCataloguePhoto });
