/*
 * Loads the plant catalogue for one user and reloads it on request. A reload, or a different
 * user, shows the loading state again and calls onReset so the screen drops what it had open.
 * Shown again after another section, it loads quietly and keeps what is open.
 */

import { useEffect, useEffectEvent, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import type { Catalogue } from '@/domain/catalogue/catalogue';
import { catalogueErrorMessage } from '@/features/catalogue/api/catalogueErrors';
import { loadCatalogue } from '@/features/catalogue/api/catalogueRepository';
import { useReloadWhenShown } from '@/shared/hooks/useReloadWhenShown';
import { useI18n } from '@/shared/i18n/I18nProvider';

export type PlantCatalogueLoad = {
  readonly data: Catalogue | null;
  readonly setData: Dispatch<SetStateAction<Catalogue | null>>;
  readonly loading: boolean;
  readonly error: string;
  readonly reload: () => void;
};

/** The catalogue as last loaded, whether a load is running, and why the last one failed. */
export function usePlantCatalogue(userId: string, onReset: () => void): PlantCatalogueLoad {
  const { t } = useI18n();
  const [data, setData] = useState<Catalogue | null>(null);
  const [status, setStatus] = useState({ loading: true, error: '' });
  const [request, setRequest] = useState({ userId, attempt: 0 });
  useReloadWhenShown(() => loadCatalogue(userId), setData);
  // A different user starts over, as a reload does.
  if (request.userId !== userId) {
    setRequest({ userId, attempt: request.attempt });
    setStatus({ loading: true, error: '' });
    onReset();
  }
  // The language at the time of failure words the message; a language change does not reload.
  const failed = useEffectEvent((problem: unknown) =>
    setStatus((current) => ({ ...current, error: catalogueErrorMessage(problem, t) })),
  );
  useEffect(() => {
    let alive = true;
    void loadCatalogue(request.userId)
      .then((next) => {
        if (alive) setData(next);
      })
      .catch((problem: unknown) => {
        if (alive) failed(problem);
      })
      .finally(() => {
        if (alive) setStatus((current) => ({ ...current, loading: false }));
      });
    return () => {
      alive = false;
    };
  }, [request]);
  function reload(): void {
    setStatus({ loading: true, error: '' });
    onReset();
    setRequest((current) => ({ ...current, attempt: current.attempt + 1 }));
  }
  return { data, setData, loading: status.loading, error: status.error, reload };
}
