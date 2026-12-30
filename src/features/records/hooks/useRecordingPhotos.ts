/*
 * The photos chosen while work is recorded. They are uploaded first and their paths go with the
 * recording, which keeps all or nothing: work is never recorded without the photos that were
 * chosen for it. A recording tried again sends the same paths, so it is the same request. The
 * form's save names the garden's photos among the reads it changed (`marks`), so they are read
 * again before it answers.
 */

import type { QueryKey } from '@tanstack/react-query';

import { workPhotosKey } from '@/features/records/api/queries';
import { uploadWorkPhoto } from '@/features/records/api/workPhotoRepository';
import { usePhotosDraft } from '@/shared/photos/usePhotosDraft';
import type { PhotosDraft } from '@/shared/photos/usePhotosDraft';

/** The photos of a recording form, and how the recording is sent with them. */
export type RecordingPhotos = Omit<PhotosDraft, 'resolve'> & {
  /** Uploads the photos chosen, calls `record` with their paths, and answers the paths it sent. */
  readonly recordWith: (record: (photoPaths: readonly string[]) => Promise<void>) => Promise<readonly string[]>;
  /** The reads a recording sent with `sent` changed, for the `marks` of the form's save: the garden's photos, when it sent some. */
  readonly marks: (sent: readonly string[] | void) => readonly QueryKey[];
};

export function useRecordingPhotos(gardenId: string): RecordingPhotos {
  const { resolve, ...draft } = usePhotosDraft([]);

  async function recordWith(record: (photoPaths: readonly string[]) => Promise<void>) {
    const paths = await resolve((id, file) => uploadWorkPhoto(gardenId, id, file));
    await record(paths);
    return paths;
  }

  return { ...draft, recordWith, marks: (sent) => (sent?.length ? [workPhotosKey(gardenId)] : []) };
}
