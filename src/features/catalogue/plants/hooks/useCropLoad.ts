/*
 * Reads the reference data and the plant catalogue for the crop editor, through their shared
 * queries, and builds its draft from the first answer. What the editor works on is that answer,
 * until a save reads both again: a change elsewhere does not move the draft. A failed read keeps
 * its message until the person tries again; an entry no longer in the data, on the first read or
 * after a save, is reported as missing, which no retry changes.
 */

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import {
  markOtherCatalogueReads,
  plantsKey,
  plantsQuery,
  referenceKey,
  referenceQuery,
} from '@/features/catalogue/api/queries';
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
  const reference = useQuery(referenceQuery);
  const plants = useQuery(plantsQuery);
  const [loaded, setLoaded] = useState<LoadedCrop>();
  const [draft, setDraft] = useState<CropDraft>();
  const [missing, setMissing] = useState(false);
  function adopt(data: ReferenceData, catalogue: Catalogue) {
    const initial = createCropDraft(data, catalogue, cropId, cultivarId);
    if (!initial) return setMissing(true);
    setLoaded({ data, catalogue, initial });
    setDraft(structuredClone(initial));
  }
  const reading = reference.isFetching || plants.isFetching;
  // What the editor works on is the first answer of both reads that is not being read again:
  // a copy the store holds out of date is not edited.
  if (!loaded && !missing && !reading && reference.data && plants.data) adopt(reference.data, plants.data);
  const problem = reference.error ?? plants.error;
  return {
    loaded,
    draft,
    setDraft,
    error: !loaded && problem && !reading ? errorText(problem, t) : '',
    missing,
    retry: () => {
      void reference.refetch();
      void plants.refetch();
    },
    refresh: async () => {
      const [data, catalogue] = await Promise.all([
        reference.refetch({ throwOnError: true }),
        plants.refetch({ throwOnError: true }),
      ]);
      markOtherCatalogueReads(client, referenceKey, plantsKey);
      if (data.data && catalogue.data) adopt(data.data, catalogue.data);
    },
  };
}
