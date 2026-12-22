import type { ReactNode } from 'react';

import type { WorkFilterState } from '@/features/calendar/types/workCalendar';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { FilterSheet } from '@/shared/ui/FilterSheet';
import { Sheet } from '@/shared/ui/Sheet';

type Props = {
  filters: WorkFilterState;
  tools: { open: boolean; onOpen: (open: boolean) => void };
  content: { planning: ReactNode; fields: ReactNode; gardenChoice: ReactNode };
  refresh: { disabled: boolean; onRefresh: () => void };
  onOpenSync?: () => void;
};

export function PhoneWorkCommands({ filters, tools, content, refresh, onOpenSync }: Props) {
  const { t } = useI18n();
  return (
    <>
      <section aria-label={t('calendar.commands')} className="space-y-3">
        <div className="flex items-center gap-2">
          <Button type="button" variant="secondary" width="auto" aria-haspopup="dialog" onClick={filters.startDraft}>
            {filters.count ? t('phone.activeFilters', { count: filters.count }) : t('workspace.filters')}
          </Button>
          <Button
            type="button"
            variant="secondary"
            width="auto"
            aria-haspopup="dialog"
            onClick={() => tools.onOpen(true)}
          >
            {t('phone.tools')}
          </Button>
        </div>
      </section>
      {filters.drafting && (
        <FilterSheet onClear={filters.clearDraft} onClose={filters.closeDraft} onApply={filters.applyDraft}>
          {content.fields}
          {content.gardenChoice}
        </FilterSheet>
      )}
      {tools.open && (
        <Sheet title={t('phone.tools')} onClose={() => tools.onOpen(false)}>
          <div className="space-y-3">
            {content.planning}
            <Button
              type="button"
              variant="secondary"
              disabled={refresh.disabled}
              onClick={() => {
                tools.onOpen(false);
                refresh.onRefresh();
              }}
            >
              {t('calendar.refreshWork')}
            </Button>
            {onOpenSync && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  tools.onOpen(false);
                  onOpenSync();
                }}
              >
                {t('calendarSync.title')}
              </Button>
            )}
          </div>
        </Sheet>
      )}
    </>
  );
}
