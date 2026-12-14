/*
 * Loads the reference data for the growing calendar, again for another user or language and on
 * each reload. What was loaded stays on screen while a reload runs; a failure is shown beside it.
 */

import { useEffect, useState } from 'react';

import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import { loadReferenceData } from '@/features/catalogue/reference/api/referenceRepository';
import { useChanged } from '@/shared/hooks/useChanged';
import { useI18n } from '@/shared/i18n/I18nProvider';

export type CalendarReferenceLoad = {
  /** The data as last loaded; undefined until the first load succeeds. */
  readonly data?: ReferenceData;
  /** Why the last load failed, or empty. */
  readonly error: string;
  readonly reload: () => void;
};

/** The reference data of the growing calendar and a way to load it again. */
export function useCalendarReference(userId: string): CalendarReferenceLoad {
  const { t } = useI18n();
  const [data, setData] = useState<ReferenceData>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  // Another user or language loads again; its failure, if any, replaces the last one.
  if (useChanged([userId, t])) setError('');
  useEffect(() => {
    let alive = true;
    void loadReferenceData(userId)
      .then((next) => {
        if (alive) setData(next);
      })
      .catch(() => {
        if (alive) setError(t('location.calendarFailed'));
      });
    return () => {
      alive = false;
    };
  }, [userId, attempt, t]);
  function reload(): void {
    setError('');
    setAttempt(attempt + 1);
  }
  return { data, error, reload };
}
