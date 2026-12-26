/*
 * The stand-in for workPhotoRepository in the UI tests: the photos of work are the fixture's
 * `workPhotos`, by the id of the activity or record. `keepWorkPhoto` is shared with the stand-ins
 * that record work with a photo, as the database keeps the two together. `workPhotosLoad`,
 * `workPhotoSave` and `photoUpload` let a test hold or fail a read, a save or an upload.
 */

import { workPhotoTexts } from '@/features/records/api/workPhotoErrors';
import type * as Real from '@/features/records/api/workPhotoRepository';
import { dataError, toDataError } from '@/shared/errors/dataError';
import { errorCodes } from '@/shared/supabase/errorCodes';

import { wordedBy } from './failures';
import { clone, fixture, logTo, passGate, refusal, standsInFor } from './fixture';

// A failure as the real repository throws it.
const photoFailure = wordedBy(workPhotoTexts);

/** Keeps the photo sent with work as it was recorded, if there was one. */
export function keepWorkPhoto(id: string, path: string | undefined): void {
  if (path) (fixture().workPhotos ??= {})[id] = path;
}

export const loadWorkPhotos: typeof Real.loadWorkPhotos = async () => {
  await passGate(fixture().workPhotosLoad, photoFailure);
  return clone(fixture().workPhotos ?? {});
};

export const uploadWorkPhoto: typeof Real.uploadWorkPhoto = async (gardenId, id, file) => {
  const upload = fixture().photoUpload;
  await passGate(upload && (() => upload(file)), (problem) =>
    dataError('photo.uploadFailed', { kind: toDataError(problem).kind }),
  );
  return `${gardenId}/${id}`;
};

export const saveWorkPhoto: typeof Real.saveWorkPhoto = async (gardenId, work, { seen, path }) => {
  const data = fixture();
  await passGate(data.workPhotoSave, photoFailure);
  logTo('workPhotoWrites', { gardenId, work, seen, path });
  const { [work.id]: current = null, ...others } = data.workPhotos ?? {};
  if (current === path) return;
  if (current !== seen) throw photoFailure(refusal(errorCodes.rowChanged));
  data.workPhotos = path ? { ...others, [work.id]: path } : others;
};

standsInFor<typeof Real>({ loadWorkPhotos, uploadWorkPhoto, saveWorkPhoto });
