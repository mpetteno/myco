/*
 * The stand-in for workPhotoRepository in the UI tests: the photos of work are the fixture's
 * `workPhotos`, by the id of the activity or record. `keepWorkPhotos` is shared with the stand-ins
 * that record work with photos, as the database keeps them together. `workPhotosLoad`,
 * `workPhotoSave` and `photoUpload` let a test hold or fail a read, a save or an upload.
 */

import { workPhotoTexts } from '@/features/records/api/workPhotoErrors';
import type * as Real from '@/features/records/api/workPhotoRepository';
import { dataError, toDataError } from '@/shared/errors/dataError';
import { errorCodes } from '@/shared/supabase/errorCodes';
import { sameData } from '@/shared/types/sameData';

import { wordedBy } from './failures';
import { clone, fixture, logTo, passGate, refusal, standsInFor } from './fixture';

// A failure as the real repository throws it.
const photoFailure = wordedBy(workPhotoTexts);

/** Keeps the photos sent with work as it was recorded, if there were any. */
export function keepWorkPhotos(id: string, paths: readonly string[] | undefined): void {
  if (paths?.length) (fixture().workPhotos ??= {})[id] = paths;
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

export const saveWorkPhotos: typeof Real.saveWorkPhotos = async (gardenId, work, { seen, paths }) => {
  const data = fixture();
  await passGate(data.workPhotoSave, photoFailure);
  logTo('workPhotoWrites', { gardenId, work, seen, paths });
  const { [work.id]: current = [], ...others } = data.workPhotos ?? {};
  if (sameData(current, paths)) return;
  if (!sameData(current, seen)) throw photoFailure(refusal(errorCodes.rowChanged));
  data.workPhotos = paths.length ? { ...others, [work.id]: paths } : others;
};

standsInFor<typeof Real>({ loadWorkPhotos, uploadWorkPhoto, saveWorkPhotos });
