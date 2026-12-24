import { useState } from 'react';
import type { ReactNode } from 'react';

import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { TodaysWorkOpenerScope } from '@/shared/navigation/TodaysWorkOpenerScope';
import { Sheet } from '@/shared/ui/Sheet';
import { StatusText } from '@/shared/ui/StatusText';
import { localDay } from '@/shared/units/days';

import { PhoneActivityList } from './phone/PhoneActivityList';

type Props = {
  /** The garden's activities, as its calendar has them. */
  entries: readonly CalendarEntry[];
  /** Whether the activities were read, and whether the last read failed. */
  work: { loaded: boolean; failed: boolean };
  /** On a computer only: a phone has the Activities tab. */
  offered: boolean;
  onOpen: (entry: CalendarEntry) => void;
  children: ReactNode;
};

/**
 * The garden's page with today's work over it: what is overdue and what is planned for today, as
 * the menu's entry opens it. Choosing an activity closes the list and opens the activity.
 */
export function TodaysWork({ entries, work, offered, onOpen, children }: Props) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <TodaysWorkOpenerScope value={offered ? () => setOpen(true) : null}>
      {children}
      {open && offered && (
        <Sheet title={t('menu.todaysWork')} onClose={() => setOpen(false)}>
          <WorkList
            entries={entries}
            work={work}
            onOpen={(entry) => {
              setOpen(false);
              onOpen(entry);
            }}
          />
        </Sheet>
      )}
    </TodaysWorkOpenerScope>
  );
}

function WorkList({ entries, work, onOpen }: Pick<Props, 'entries' | 'work' | 'onOpen'>) {
  const { t } = useI18n();
  const today = localDay();
  const groups: { title: TranslationKey; items: CalendarEntry[] }[] = [
    { title: 'activity.status.overdue', items: entries.filter((entry) => entry.status === 'overdue') },
    { title: 'common.today', items: entries.filter((entry) => entry.status === 'planned' && entry.date === today) },
  ];
  const none = groups.every((group) => !group.items.length);
  if (!work.loaded) return <StatusText>{t('common.loading')}</StatusText>;
  // A read that failed says so at the top of the page; what an earlier one found is still listed.
  if (none) return <p>{t(work.failed ? 'menu.todaysWorkUnread' : 'menu.todaysWorkNone')}</p>;
  return (
    <div className="space-y-5">
      {groups.map(
        ({ title, items }) =>
          items.length > 0 && (
            <section key={title} className="space-y-2">
              <h3 className="font-semibold">{t(title)}</h3>
              <PhoneActivityList entries={items} onOpen={onOpen} />
            </section>
          ),
      )}
    </div>
  );
}
