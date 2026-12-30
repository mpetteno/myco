import { Fragment } from 'react';

import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import { CareDueSection } from '@/features/calendar/components/CareDueSection';
import { useCareDue } from '@/features/calendar/hooks/useCareDue';
import type { CareGarden } from '@/features/calendar/types/careDue';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { PhoneActivityList } from './PhoneActivityList';

/**
 * The garden's work on a phone: what is overdue, what is planned for today, the care its crops
 * ask for, and what is planned later; or the work that is done.
 */
export function PhoneAgenda({
  entries,
  care,
  today,
  completed,
  onFilter,
  onOpen,
}: {
  entries: readonly CalendarEntry[];
  /** What the care to do is worked out from. */
  care: CareGarden;
  today: string;
  completed: boolean;
  onFilter: (completed: boolean) => void;
  onOpen: (entry: CalendarEntry) => void;
}) {
  const { t } = useI18n();
  const careDue = useCareDue(care);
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
      {groups.every((group) => !group.items.length) && (completed || careDue.empty) && (
        <p className="text-sm">{t(completed ? 'phone.noCompletedWork' : 'phone.noActiveWork')}</p>
      )}
      {groups.map(({ title, items }) => (
        <Fragment key={title}>
          {/* The care to do comes after today's work and before what is planned later. */}
          {title === 'phone.upcoming' && <CareDueSection care={careDue} headingLevel={2} />}
          {items.length > 0 && (
            <section className="space-y-2">
              {!completed && <h2 className="font-semibold">{t(title)}</h2>}
              <PhoneActivityList entries={items} onOpen={onOpen} />
            </section>
          )}
        </Fragment>
      ))}
    </div>
  );
}
