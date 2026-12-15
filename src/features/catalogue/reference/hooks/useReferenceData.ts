/*
 * Loads the reference catalogue for one user and reloads it on request. A reload, or a different
 * user, shows the loading state again and calls onReset so the screen drops what it had open.
 * Shown again after another section, it loads quietly and keeps what is open.
 */

import { useEffect, useEffectEvent, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import { catalogueErrorMessage } from '@/features/catalogue/api/catalogueErrors';
import { loadReferenceData } from '@/features/catalogue/reference/api/referenceRepository';
import { useReloadWhenShown } from '@/shared/hooks/useReloadWhenShown';
import { useI18n } from '@/shared/i18n/I18nProvider';

export type ReferenceDataLoad = {
  /** The data as last loaded; undefined while a load runs or after it failed. */
  readonly data?: ReferenceData;
  readonly setData: Dispatch<SetStateAction<ReferenceData | undefined>>;
  /** Why the last load failed, or empty. */
  readonly error: string;
  readonly reload: () => void;
};

/** The reference data, loaded once per user and again on each reload. */
export function useReferenceData(userId: string, onReset: () => void): ReferenceDataLoad {
  const { t } = useI18n();
  const [data, setData] = useState<ReferenceData>();
  const [error, setError] = useState('');
  const [request, setRequest] = useState({ userId, attempt: 0 });
  useReloadWhenShown(() => loadReferenceData(userId), setData);
  // A different user starts over, as a reload does.
  if (request.userId !== userId) {
    setRequest({ userId, attempt: request.attempt });
    setError('');
    setData(undefined);
    onReset();
  }
  // The language at the time of failure words the message; a language change does not reload.
  const failed = useEffectEvent((problem: unknown) => setError(catalogueErrorMessage(problem, t)));
  useEffect(() => {
    let alive = true;
    void loadReferenceData(request.userId)
      .then((next) => {
        if (alive) setData(next);
      })
      .catch((problem: unknown) => {
        if (alive) failed(problem);
      });
    return () => {
      alive = false;
    };
  }, [request]);
  function reload(): void {
    setError('');
    setData(undefined);
    onReset();
    setRequest((current) => ({ ...current, attempt: current.attempt + 1 }));
  }
  return { data, setData, error, reload };
}
