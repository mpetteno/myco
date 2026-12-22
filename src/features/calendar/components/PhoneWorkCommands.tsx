import type { ReactNode } from 'react';

import type { WorkFilterState, WorkRefresh } from '@/features/calendar/types/workCalendar';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { FilterSheet } from '@/shared/ui/FilterSheet';
import { Sheet } from '@/shared/ui/Sheet';

type Props = {
  filters: WorkFilterState;
  /** The filter sheet's fields. */
  fields: ReactNode;
  /** Whether the tools sheet is open, and how it opens and closes. */
  toolsOpen: boolean;
  onTools: (open: boolean) => void;
  /** The tools sheet's first command. */
  planning: ReactNode;
  refresh: WorkRefresh;
  onOpenSync?: () => void;
};

export function PhoneWorkCommands({ filters, fields, toolsOpen, onTools, planning, refresh, onOpenSync }: Props) {
  const { t } = useI18n();
  return (
    <>
      <section aria-label={t('calendar.commands')} className="space-y-3">
        <div className="flex items-center gap-2">
          <Button type="button" variant="secondary" width="auto" aria-haspopup="dialog" onClick={filters.startDraft}>
            {filters.count ? t('phone.activeFilters', { count: filters.count }) : t('workspace.filters')}
          </Button>
          <Button type="button" variant="secondary" width="auto" aria-haspopup="dialog" onClick={() => onTools(true)}>
            {t('phone.tools')}
          </Button>
        </div>
      </section>
      {filters.drafting && (
        <FilterSheet onClear={filters.clearDraft} onClose={filters.closeDraft} onApply={filters.applyDraft}>
          {fields}
        </FilterSheet>
      )}
      {toolsOpen && (
        <Sheet title={t('phone.tools')} onClose={() => onTools(false)}>
          <div className="space-y-3">
            {planning}
            <Button
              type="button"
              variant="secondary"
              disabled={refresh.disabled}
              onClick={() => {
                onTools(false);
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
                  onTools(false);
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
