/*
 * The stand-in for photoRepository in the UI tests: every download is the same small image.
 * Uploads go through the note and catalogue photo stand-ins, so a direct upload fails.
 */

import type * as Real from '@/shared/photos/photoRepository';

import { standsInFor } from './fixture';

export const downloadPhoto: typeof Real.downloadPhoto = async () => new Blob(['photo'], { type: 'image/webp' });

export const uploadStagedPhoto: typeof Real.uploadStagedPhoto = async () => {
  throw new Error('A photo upload is outside the stand-in fixture');
};

standsInFor<typeof Real>({ downloadPhoto, uploadStagedPhoto });
