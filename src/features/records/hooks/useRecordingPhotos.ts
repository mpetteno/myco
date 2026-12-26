/*
 * The photos chosen while work is recorded. They are uploaded first and their paths go with the
 * recording, which keeps all or nothing: work is never recorded without the photos that were
 * chosen for it. A recording tried again sends the same paths, so it is the same request.
 */

import { useQueryClient } from '@tanstack/react-query';

import { workPhotosKey } from '@/features/records/api/queries';
import { uploadWorkPhoto } from '@/features/records/api/workPhotoRepository';
import { usePhotosDraft } from '@/shared/photos/usePhotosDraft';
import type { PhotosDraft } from '@/shared/photos/usePhotosDraft';

/** The photos of a recording form, and how the recording is sent with them. */
export type RecordingPhotos = Omit<PhotosDraft, 'resolve'> & {
  /** Uploads the photos chosen and calls `record` with their paths. */
  readonly recordWith: (record: (photoPaths: readonly string[]) => Promise<void>) => Promise<void>;
};

export function useRecordingPhotos(gardenId: string): RecordingPhotos {
  const client = useQueryClient();
  const { resolve, ...draft } = usePhotosDraft([]);

  async function recordWith(record: (photoPaths: readonly string[]) => Promise<void>) {
    const paths = await resolve((id, file) => uploadWorkPhoto(gardenId, id, file));
    await record(paths);
    if (paths.length) void client.invalidateQueries({ queryKey: workPhotosKey(gardenId) });
  }

  return { ...draft, recordWith };
}
