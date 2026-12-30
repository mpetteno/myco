/*
 * The photos of work already recorded: which ones it has, and the form that adds them or takes
 * them away. The photos of a garden are one read, shared by every entry on screen; the form saves
 * through the save of the screen it is drawn in (workSaveScope.ts), which reads them again.
 */

import { useQuery } from '@tanstack/react-query';

import type { PhotographedWork, WorkPhotos } from '@/domain/calendar/workPhotos';
import { workPhotosKey, workPhotosQuery } from '@/features/records/api/queries';
import { saveWorkPhotos, uploadWorkPhoto } from '@/features/records/api/workPhotoRepository';
import { useSaveWork } from '@/features/records/hooks/workSaveScope';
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

/** Every photo of the garden's work and days, once they are read. */
export function useGardenPhotos(gardenId: string): WorkPhotos | undefined {
  return useQuery(workPhotosQuery(gardenId)).data;
}

/** The photos the work has now. */
export function useWorkPhotos(gardenId: string, work: PhotographedWork): WorkPhotosRead {
  const { data, isError } = useQuery(workPhotosQuery(gardenId));
  return { paths: data?.[work.id] ?? NO_PHOTOS, loaded: data !== undefined, failed: isError && !data };
}

/** The form for the photos of `work`, opened while it had the photos `seen`. */
export function useWorkPhotosForm(gardenId: string, work: PhotographedWork, seen: readonly string[]): WorkPhotosForm {
  const draft = usePhotosDraft(seen);
  const saveWork = useSaveWork();
  // The form's own pending and failure; the screen's save sends the change and reads the photos again.
  const saving = useSave<PhotographedWork, void>({
    name: 'work photos',
    save: (of) =>
      saveWork({
        gardenId,
        marks: [workPhotosKey(gardenId)],
        send: async () => {
          const paths = await draft.resolve((id, file) => uploadWorkPhoto(gardenId, id, file));
          await saveWorkPhotos(gardenId, of, { seen, paths });
        },
      }),
  });
  return {
    draft,
    pending: saving.pending,
    failure: saving.failure,
    save: async () => (await saving.run(work)).status === 'saved',
  };
}
