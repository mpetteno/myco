import type { ReactNode, RefObject } from 'react';

import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import type { PhoneStatus } from '@/features/garden-workspace/types/phoneWorkspace';
import { phoneScrollClass, showsWork } from '@/features/garden-workspace/utils/phoneTabs';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { PhoneAgenda } from './PhoneAgenda';

type Props = {
  shown: boolean;
  scrollRef: RefObject<HTMLDivElement | null>;
  status: PhoneStatus;
  entries: readonly CalendarEntry[];
  /** Whether the agenda lists the completed work, and the way to switch. */
  filter: { completed: boolean; onFilter: (completed: boolean) => void };
  retry: ReactNode;
  onOpen: (entry: CalendarEntry) => void;
  onRefresh: () => void;
};

export function PhoneAgendaTab({ shown, scrollRef, status, entries, filter, retry, onOpen, onRefresh }: Props) {
  const { t } = useI18n();
  return (
    <div ref={scrollRef} hidden={!shown} inert={!shown} className={phoneScrollClass}>
      <div className="phone-content space-y-6">
        {retry}
        {!status.workLoaded && (
          <p role="status" className="text-sm">
            {t('workspace.loading')}
          </p>
        )}
        {showsWork(status, entries) && (
          <PhoneAgenda
            entries={entries}
            today={status.today}
            completed={filter.completed}
            onFilter={filter.onFilter}
            onOpen={onOpen}
          />
        )}
        <Button variant="secondary" width="auto" disabled={status.refreshing} onClick={onRefresh}>
          {t('phone.refresh')}
        </Button>
      </div>
    </div>
  );
}
