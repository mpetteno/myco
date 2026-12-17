/*
 * Reads the reference data for the crop editor, with the plant catalogue the Crops list shows,
 * and builds its draft from the first answer. What the editor works on is that
 * answer, until a save reads it again: a change elsewhere does not move the draft. A failed read keeps
 * its message until the person tries again; an entry no longer in the data, on the first read or
 * after a save, is reported as missing, which no retry changes.
 */

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import { catalogueSaved, fetchWithPlants, referenceRead } from '@/features/catalogue/api/queries';
import { useWithPlants } from '@/features/catalogue/hooks/useWithPlants';
import type { LoadedCrop } from '@/features/catalogue/plants/types/cropEditorScope';
import { createCropDraft } from '@/features/catalogue/plants/utils/cropDraft';
import type { CropDraft } from '@/features/catalogue/plants/utils/cropEditor';
import { errorText } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** The entry to read: a crop, or one of its cultivars. */
export type CropTarget = { readonly cropId: string; readonly cultivarId?: string };

export type CropLoad = {
  readonly loaded?: LoadedCrop;
  readonly draft?: CropDraft;
  readonly setDraft: Dispatch<SetStateAction<CropDraft | undefined>>;
  /** Why the first read failed, or empty. */
  readonly error: string;
  /** The crop or cultivar is not in the data: removed since the list was read. */
  readonly missing: boolean;
  readonly retry: () => void;
  /** Reads again after a save; rejects when the read fails. */
  readonly refresh: () => Promise<void>;
};

/** The catalogue as read for one entry and the draft built from it. */
export function useCropLoad({ cropId, cultivarId }: CropTarget): CropLoad {
  const { t } = useI18n();
  const client = useQueryClient();
  const reference = useWithPlants(referenceRead);
  const [loaded, setLoaded] = useState<LoadedCrop>();
  const [draft, setDraft] = useState<CropDraft>();
  const [missing, setMissing] = useState(false);
  function adopt(data: ReferenceData) {
    const initial = createCropDraft(data, data.plants, cropId, cultivarId);
    if (!initial) return setMissing(true);
    setLoaded({ data, catalogue: data.plants, initial });
    setDraft(structuredClone(initial));
  }
  // What the editor works on is the first answer that is not being read again: a copy the store
  // holds out of date is not edited.
  if (!loaded && !missing && !reference.isFetching && reference.data) adopt(reference.data);
  return {
    loaded,
    draft,
    setDraft,
    error: !loaded && reference.error && !reference.isFetching ? errorText(reference.error, t) : '',
    missing,
    retry: () => void reference.refetch(),
    refresh: async () => {
      await catalogueSaved(client);
      adopt(await fetchWithPlants(client, referenceRead));
    },
  };
}
