/*
 * The photos of work already recorded: which ones it has, and the form that adds them or takes
 * them away. The photos of a garden are one read, shared by every entry on screen.
 */

import { useQuery } from '@tanstack/react-query';

import type { PhotographedWork } from '@/domain/calendar/workPhotos';
import { workPhotosKey, workPhotosQuery } from '@/features/records/api/queries';
import { saveWorkPhotos, uploadWorkPhoto } from '@/features/records/api/workPhotoRepository';
import type { DataError } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { usePhotosDraft } from '@/shared/photos/usePhotosDraft';
import type { PhotosDraft } from '@/shared/photos/usePhotosDraft';

/** The photos of recorded work: their paths, and whether they are known yet. */
export type WorkPhotosRead = {
  readonly paths: readonly string[];
  readonly loaded: boolean;
  readonly failed: boolean;
};

/** The form of the photos of recorded work. */
export type WorkPhotosForm = {
  readonly draft: PhotosDraft;
  readonly pending: boolean;
  readonly failure: DataError | undefined;
  /** Saves the photos as the form has them; answers whether they were saved. */
  readonly save: () => Promise<boolean>;
};

const NO_PHOTOS: readonly string[] = [];

/** The photos the work has now. */
export function useWorkPhotos(gardenId: string, work: PhotographedWork): WorkPhotosRead {
  const { data, isError } = useQuery(workPhotosQuery(gardenId));
  return { paths: data?.[work.id] ?? NO_PHOTOS, loaded: data !== undefined, failed: isError && !data };
}

/** The form for the photos of `work`, opened while it had the photos `seen`. */
export function useWorkPhotosForm(gardenId: string, work: PhotographedWork, seen: readonly string[]): WorkPhotosForm {
  const draft = usePhotosDraft(seen);
  const saving = useSave<PhotographedWork, void>({
    name: 'work photos',
    save: async (of) => {
      const paths = await draft.resolve((id, file) => uploadWorkPhoto(gardenId, id, file));
      await saveWorkPhotos(gardenId, of, { seen, paths });
    },
    marks: () => [workPhotosKey(gardenId)],
  });
  return {
    draft,
    pending: saving.pending,
    failure: saving.failure,
    save: async () => (await saving.run(work)).status === 'saved',
  };
}
