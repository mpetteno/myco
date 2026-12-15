/*
 * Loads the mulch catalogue for one person and loads it again on request. A reload, or another
 * person, shows the loading state again and calls onReset so the screen drops what it had open.
 * Shown again after another section, it loads quietly and keeps what is open.
 * See docs/mulch.md.
 */

import { useEffect, useEffectEvent, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import type { MulchCatalogue } from '@/domain/catalogue/mulchCatalogue';
import { mulchCatalogueError } from '@/features/catalogue/mulch-materials/api/mulchCatalogueErrors';
import { loadMulchCatalogue } from '@/features/catalogue/mulch-materials/api/mulchCatalogueRepository';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import { useReloadWhenShown } from '@/shared/hooks/useReloadWhenShown';
import { useI18n } from '@/shared/i18n/I18nProvider';

export type MulchCatalogueLoad = {
  readonly data: MulchCatalogue | null;
  readonly setData: Dispatch<SetStateAction<MulchCatalogue | null>>;
  readonly loading: boolean;
  readonly error: string;
  readonly reload: () => void;
};

/** The mulch catalogue as last loaded, whether a load is running, and why the last one failed. */
export function useMulchCatalogue(userId: string, onReset: () => void): MulchCatalogueLoad {
  const { t } = useI18n();
  const [data, setData] = useState<MulchCatalogue | null>(null);
  const [status, setStatus] = useState({ loading: true, error: '' });
  const [request, setRequest] = useState({ userId, attempt: 0 });
  useReloadWhenShown(() => loadMulchCatalogue(userId), setData);
  // Another person starts over, as a reload does.
  if (request.userId !== userId) {
    setRequest({ userId, attempt: request.attempt });
    setStatus({ loading: true, error: '' });
    onReset();
  }
  // The language at the time of failure words the message; a language change does not reload.
  const failed = useEffectEvent((problem: unknown) =>
    setStatus((current) => ({ ...current, error: storageErrorText(mulchCatalogueError(problem), t) })),
  );
  useEffect(() => {
    let alive = true;
    void loadMulchCatalogue(request.userId)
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
