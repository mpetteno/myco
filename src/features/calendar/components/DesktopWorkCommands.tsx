import type { ReactNode } from 'react';

import type { WorkRefresh } from '@/features/calendar/types/workCalendar';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type Props = {
  filtersOpen: boolean;
  onToggleFilters: () => void;
  planning: ReactNode;
  fields: ReactNode;
  gardenChoice: ReactNode;
  refresh: WorkRefresh;
  onOpenSync?: () => void;
};

export function DesktopWorkCommands({
  filtersOpen,
  onToggleFilters,
  planning,
  fields,
  gardenChoice,
  refresh,
  onOpenSync,
}: Props) {
  const { t } = useI18n();
  return (
    <>
      <section className="space-y-3 border-b border-stone-200 pb-4 dark:border-stone-800">
        <div className="flex flex-wrap items-center gap-2 sm:[&>button]:w-auto">
          <div className="min-w-0 flex-1 sm:flex-none">{planning}</div>
          <Button type="button" variant="secondary" aria-expanded={filtersOpen} onClick={onToggleFilters}>
            {t('workspace.filters')}
          </Button>
          <div className="flex w-full gap-2 sm:w-auto sm:[&>button]:w-auto">
            <Button type="button" variant="secondary" onClick={refresh.onRefresh} disabled={refresh.disabled}>
              {t('timeline.refresh')}
            </Button>
            {onOpenSync && (
              <Button type="button" variant="secondary" onClick={onOpenSync}>
                {t('calendarSync.title')}
              </Button>
            )}
          </div>
        </div>
        {filtersOpen && fields}
      </section>
      {filtersOpen && gardenChoice}
    </>
  );
}
