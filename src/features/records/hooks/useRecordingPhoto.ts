/*
 * The photo chosen while work is recorded. It is uploaded first and its path goes with the
 * recording, which keeps both or neither: work is never recorded without the photo that was
 * chosen for it. A recording tried again sends the same path, so it is the same request.
 */

import { useQueryClient } from '@tanstack/react-query';

import { workPhotosKey } from '@/features/records/api/queries';
import { uploadWorkPhoto } from '@/features/records/api/workPhotoRepository';
import { usePhotoDraft } from '@/shared/photos/usePhotoDraft';
import type { PhotoDraft } from '@/shared/photos/usePhotoDraft';

/** The photo of a recording form, and how the recording is sent with it. */
export type RecordingPhoto = Omit<PhotoDraft, 'resolve'> & {
  /** Uploads the photo, if one was chosen, and calls `record` with its path. */
  readonly recordWith: (record: (photoPath: string | undefined) => Promise<void>) => Promise<void>;
};

export function useRecordingPhoto(gardenId: string): RecordingPhoto {
  const client = useQueryClient();
  const { resolve, ...photo } = usePhotoDraft();

  async function recordWith(record: (photoPath: string | undefined) => Promise<void>) {
    const path = (await resolve((id, file) => uploadWorkPhoto(gardenId, id, file))) ?? undefined;
    await record(path);
    if (path) void client.invalidateQueries({ queryKey: workPhotosKey(gardenId) });
  }

  return {
    ...photo,
    // A photo taken away before the work is recorded was never there.
    change: (next) => photo.change(next ?? undefined),
    recordWith,
  };
}
