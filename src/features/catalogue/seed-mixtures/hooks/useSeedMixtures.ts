/*
 * Loads the plant catalogue and the seed mixtures together for one person, and loads them again
 * on request. A reload, or another person, shows the loading state again and calls onReset.
 * Shown again after another section, they load quietly and keep what is open.
 * See docs/catalogues.md, "Seed mixtures".
 */

import { useEffect, useEffectEvent, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import { catalogueErrorMessage } from '@/features/catalogue/api/catalogueErrors';
import { loadCatalogue } from '@/features/catalogue/api/catalogueRepository';
import { loadSeedMixtures } from '@/features/catalogue/seed-mixtures/api/seedMixtureRepository';
import { useReloadWhenShown } from '@/shared/hooks/useReloadWhenShown';
import { useI18n } from '@/shared/i18n/I18nProvider';

export type SeedMixtureData = { readonly catalogue: Catalogue; readonly mixtures: readonly SeedMixture[] };

export type SeedMixtureLoad = {
  /** The catalogue and the mixtures as last loaded; undefined while loading or after a failure. */
  readonly data: SeedMixtureData | undefined;
  readonly setData: Dispatch<SetStateAction<SeedMixtureData | undefined>>;
  /** Why the last load failed, or empty. */
  readonly error: string;
  readonly reload: () => void;
};

/** The seed mixtures with the plant catalogue they name, and a way to load both again. */
export function useSeedMixtures(userId: string, onReset: () => void): SeedMixtureLoad {
  const { t } = useI18n();
  const [data, setData] = useState<SeedMixtureData>();
  const [error, setError] = useState('');
  const [request, setRequest] = useState({ userId, attempt: 0 });
  useReloadWhenShown(
    () => Promise.all([loadCatalogue(userId), loadSeedMixtures()]),
    ([catalogue, mixtures]) => setData({ catalogue, mixtures }),
  );
  // Another person starts over, as a reload does.
  if (request.userId !== userId) {
    setRequest({ userId, attempt: request.attempt });
    setData(undefined);
    setError('');
    onReset();
  }
  // The language at the time of failure words the message; a language change does not reload.
  const failed = useEffectEvent((problem: unknown) => setError(catalogueErrorMessage(problem, t)));
  useEffect(() => {
    let alive = true;
    void Promise.all([loadCatalogue(request.userId), loadSeedMixtures()])
      .then(([catalogue, mixtures]) => {
        if (alive) setData({ catalogue, mixtures });
      })
      .catch((problem: unknown) => {
        if (alive) failed(problem);
      });
    return () => {
      alive = false;
    };
  }, [request]);
  function reload(): void {
    setData(undefined);
    setError('');
    onReset();
    setRequest((current) => ({ ...current, attempt: current.attempt + 1 }));
  }
  return { data, setData, error, reload };
}
