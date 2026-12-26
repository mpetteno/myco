/*
 * The stand-in for photoRepository in the UI tests: every download is the same small image, and `photoDownloads` counts them.
 * Uploads go through the note, work and catalogue photo stand-ins, so a direct upload fails.
 */

import type * as Real from '@/shared/photos/photoRepository';

import { fixture, standsInFor } from './fixture';

export const downloadPhoto: typeof Real.downloadPhoto = async () => {
  const data = fixture();
  data.photoDownloads = (data.photoDownloads ?? 0) + 1;
  return new Blob(['photo'], { type: 'image/webp' });
};

export const uploadStagedPhoto: typeof Real.uploadStagedPhoto = async () => {
  throw new Error('A photo upload is outside the stand-in fixture');
};

export const uploadGardenPhoto: typeof Real.uploadGardenPhoto = async () => {
  throw new Error('A photo upload is outside the stand-in fixture');
};

standsInFor<typeof Real>({ downloadPhoto, uploadStagedPhoto, uploadGardenPhoto });
