/*
 * The photo of work already recorded: which one it has, and the form that adds, changes or takes
 * it away. The photos of a garden are one read, shared by every entry on screen.
 */

import { useQuery } from '@tanstack/react-query';

import type { PhotographedWork } from '@/domain/calendar/workPhotos';
import { workPhotosKey, workPhotosQuery } from '@/features/records/api/queries';
import { saveWorkPhoto, uploadWorkPhoto } from '@/features/records/api/workPhotoRepository';
import type { DataError } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { usePhotoDraft } from '@/shared/photos/usePhotoDraft';
import type { PhotoDraft } from '@/shared/photos/usePhotoDraft';

/** The photo of recorded work: its path, and whether that is known yet. */
export type WorkPhotoRead = {
  readonly path: string | undefined;
  readonly loaded: boolean;
  readonly failed: boolean;
};

/** The form of the photo of recorded work. */
export type WorkPhotoForm = {
  readonly photo: PhotoDraft;
  readonly pending: boolean;
  readonly failure: DataError | undefined;
  /** Saves the photo as the form has it; answers whether it was saved. */
  readonly save: () => Promise<boolean>;
};

/** The photo the work has now. */
export function useWorkPhoto(gardenId: string, work: PhotographedWork): WorkPhotoRead {
  const { data, isError } = useQuery(workPhotosQuery(gardenId));
  return { path: data?.[work.id], loaded: data !== undefined, failed: isError && !data };
}

/** The form for the photo of `work`, opened while it had the photo `seen`. */
export function useWorkPhotoForm(gardenId: string, work: PhotographedWork, seen: string | undefined): WorkPhotoForm {
  const photo = usePhotoDraft();
  const saving = useSave<PhotographedWork, void>({
    name: 'work photo',
    save: async (of) => {
      const path = await photo.resolve((id, file) => uploadWorkPhoto(gardenId, id, file));
      if (path !== undefined) await saveWorkPhoto(gardenId, of, { seen: seen ?? null, path });
    },
    marks: () => [workPhotosKey(gardenId)],
  });
  return {
    photo,
    pending: saving.pending,
    failure: saving.failure,
    save: async () => (await saving.run(work)).status === 'saved',
  };
}
