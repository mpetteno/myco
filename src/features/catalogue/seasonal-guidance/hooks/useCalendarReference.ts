/*
 * The reference catalogue for the seasonal guidance, read with the plants, and whether the person
 * administers the catalogue, read beside it: nothing shows until both are known. What was read
 * stays on screen while it is read again. A first read that fails says so where the calendar would
 * be. The calendar's Refresh reads every catalogue part on screen again, the translated names
 * too, and keeps why it failed, for the words over the calendar; a read the store makes on its
 * own fails quietly while the calendar is shown. See docs/architecture.md, "Loaded data".
 */

import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import { referenceRead } from '@/features/catalogue/api/queries';
import { useCatalogueAdmin } from '@/features/catalogue/hooks/useCatalogueAdmin';
import { useCatalogueRefresh } from '@/features/catalogue/hooks/useCatalogueSection';
import type { CatalogueRefreshState } from '@/features/catalogue/hooks/useCatalogueSection';
import { useWithPlantCatalogue } from '@/features/catalogue/hooks/useWithPlantCatalogue';
import { useI18n } from '@/shared/i18n/I18nProvider';

export type CalendarReferenceLoad = {
  /** The data as last read; undefined until a read succeeds and the flag is known. */
  readonly references?: ReferenceTablesWithCrops;
  /** The person administers the catalogue; false while the check fails. */
  readonly isAdmin: boolean;
  /** That the read failed, when there is nothing to show; or empty. */
  readonly error: string;
  /** Reads the reference data and the plants again, for Retry when nothing is shown. */
  readonly reload: () => void;
  /** The calendar's Refresh: whether it runs and why the last one failed. */
  readonly refresh: CatalogueRefreshState;
};

/** The reference data of the seasonal guidance, a Retry and a Refresh. */
export function useCalendarReference(): CalendarReferenceLoad {
  const { t } = useI18n();
  const { data, isError, isFetching, refetch } = useWithPlantCatalogue(referenceRead);
  const admin = useCatalogueAdmin();
  const refresh = useCatalogueRefresh();
  return {
    references: admin.known ? data : undefined,
    isAdmin: admin.value,
    error: data === undefined && isError && !isFetching ? t('location.calendarFailed') : '',
    reload: () => void refetch(),
    refresh,
  };
}
