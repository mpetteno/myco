/*
 * The reference catalogue for the growing calendar, read with the plants, so a Refresh reads
 * the crops and varieties again too. What was read stays on screen while it is read again, and
 * a read that fails says so, also over what was read before, until a read succeeds.
 */

import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import { referenceRead } from '@/features/catalogue/api/queries';
import { useWithPlants } from '@/features/catalogue/hooks/useWithPlants';
import { useI18n } from '@/shared/i18n/I18nProvider';

export type CalendarReferenceLoad = {
  /** The data as last read; undefined until a read succeeds. */
  readonly data?: ReferenceData;
  /** That the last read failed; empty while a read runs or after one succeeded. */
  readonly error: string;
  readonly reload: () => void;
};

/** The reference data of the growing calendar and a way to read it again. */
export function useCalendarReference(): CalendarReferenceLoad {
  const { t } = useI18n();
  const { data, isError, isFetching, refetch } = useWithPlants(referenceRead);
  return {
    data,
    error: isError && !isFetching ? t('location.calendarFailed') : '',
    reload: () => void refetch(),
  };
}
