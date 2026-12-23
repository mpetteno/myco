import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { PhoneActivityList } from './PhoneActivityList';

export function PhoneAgenda({
  entries,
  today,
  completed,
  onFilter,
  onOpen,
}: {
  entries: readonly CalendarEntry[];
  today: string;
  completed: boolean;
  onFilter: (completed: boolean) => void;
  onOpen: (entry: CalendarEntry) => void;
}) {
  const { t } = useI18n();
  const groups: { title: TranslationKey; items: CalendarEntry[] }[] = completed
    ? [{ title: 'activity.status.completed', items: entries.filter((entry) => entry.status === 'completed').reverse() }]
    : [
        { title: 'activity.status.overdue', items: entries.filter((entry) => entry.status === 'overdue') },
        {
          title: 'common.today',
          items: entries.filter((entry) => entry.status === 'planned' && entry.date === today),
        },
        { title: 'phone.upcoming', items: entries.filter((entry) => entry.status === 'planned' && entry.date > today) },
      ];
  return (
    <div className="space-y-5">
      <div role="group" aria-label={t('activity.statusLabel')} className="grid grid-cols-2 gap-2">
        <Button variant="secondary" aria-pressed={!completed} onClick={() => onFilter(false)}>
          {t('phone.activeWork')}
        </Button>
        <Button variant="secondary" aria-pressed={completed} onClick={() => onFilter(true)}>
          {t('activity.status.completed')}
        </Button>
      </div>
      {groups.every((group) => !group.items.length) && (
        <p className="text-sm">{t(completed ? 'phone.noCompletedWork' : 'phone.noActiveWork')}</p>
      )}
      {groups.map(
        ({ title, items }) =>
          items.length > 0 && (
            <section key={title} className="space-y-2">
              {!completed && <h2 className="font-semibold">{t(title)}</h2>}
              <PhoneActivityList entries={items} onOpen={onOpen} />
            </section>
          ),
      )}
    </div>
  );
}
