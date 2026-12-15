/*
 * Loads the reference data and the catalogue for the crop editor and builds its draft. A failed
 * load keeps its message until the person tries again; an entry no longer in the data, on the
 * first load or after a save, is reported as missing, which no retry changes.
 */

import { useEffect, useEffectEvent, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import { catalogueErrorMessage } from '@/features/catalogue/api/catalogueErrors';
import { loadCatalogue } from '@/features/catalogue/api/catalogueRepository';
import type { LoadedCrop } from '@/features/catalogue/plants/types/cropEditorScope';
import { createCropDraft } from '@/features/catalogue/plants/utils/cropDraft';
import type { CropDraft } from '@/features/catalogue/plants/utils/cropEditor';
import { loadReferenceData } from '@/features/catalogue/reference/api/referenceRepository';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** The entry to load: a crop, or one of its cultivars. */
export type CropTarget = { readonly userId: string; readonly cropId: string; readonly cultivarId?: string };

export type CropLoad = {
  readonly loaded?: LoadedCrop;
  readonly draft?: CropDraft;
  readonly setDraft: Dispatch<SetStateAction<CropDraft | undefined>>;
  /** Why the first load failed, or empty. */
  readonly error: string;
  /** The crop or cultivar is not in the data: removed since the list was read. */
  readonly missing: boolean;
  readonly retry: () => void;
  /** Loads again after a save; rejects when the load fails. */
  readonly refresh: () => Promise<void>;
};

/** The loaded catalogue and the draft built from it, loaded once per entry and on each retry. */
export function useCropLoad(target: CropTarget): CropLoad {
  const { t } = useI18n();
  const [loaded, setLoaded] = useState<LoadedCrop>();
  const [draft, setDraft] = useState<CropDraft>();
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const [missing, setMissing] = useState(false);
  const failed = useEffectEvent((problem: unknown) => setError(catalogueErrorMessage(problem, t)));
  const { userId, cropId, cultivarId } = target;
  useEffect(() => {
    let alive = true;
    void readCrop({ userId, cropId, cultivarId })
      .then((next) => {
        if (!alive) return;
        if (!next) return setMissing(true);
        setLoaded(next);
        setDraft(structuredClone(next.initial));
      })
      .catch((problem: unknown) => {
        if (alive) failed(problem);
      });
    return () => {
      alive = false;
    };
  }, [userId, cropId, cultivarId, attempt]);
  async function refresh() {
    const next = await readCrop(target);
    if (!next) return setMissing(true);
    setLoaded(next);
    setDraft(structuredClone(next.initial));
  }
  return {
    loaded,
    draft,
    setDraft,
    error,
    missing,
    retry: () => {
      setError('');
      setAttempt(attempt + 1);
    },
    refresh,
  };
}

// The loaded entry, or nothing when it is not in the data.
async function readCrop({ userId, cropId, cultivarId }: CropTarget): Promise<LoadedCrop | undefined> {
  const [data, catalogue] = await Promise.all([loadReferenceData(userId), loadCatalogue(userId)]);
  const initial = createCropDraft(data, catalogue, cropId, cultivarId);
  return initial && { data, catalogue, initial };
}
