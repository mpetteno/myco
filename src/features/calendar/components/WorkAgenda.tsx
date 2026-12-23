import type { ReactNode } from 'react';

import { isDueWork } from '@/domain/calendar/calendarEntries';
import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import { useRecordFocus } from '@/features/calendar/hooks/useRecordFocus';
import type { ShownWorkCalendar } from '@/features/calendar/hooks/useWorkCalendar';
import type { CalendarDates } from '@/features/calendar/types/workCalendar';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { faintText } from '@/shared/ui/classNames';
import { formatDay, formatMonth } from '@/shared/units/days';

import { WorkEntryCard } from './WorkEntryCard';

type Props = {
  dates: CalendarDates;
  entries: readonly CalendarEntry[];
  loading: boolean;
  /** The work could not be read; the screen says why. */
  failed: boolean;
  /** Opening or recording an entry is off while another opens. */
  disabled: boolean;
  work: Pick<ShownWorkCalendar, 'today' | 'gardenName' | 'open' | 'record'>;
  /** Placed above the work: the harvest of the days shown. */
  children?: ReactNode;
};

export function WorkAgenda({ dates, entries, loading, failed, disabled, work, children }: Props) {
  const { t, locale } = useI18n();
  const { agenda, pressed } = useRecordFocus(entries);
  function record(entry: CalendarEntry) {
    pressed(entry);
    work.record(entry);
  }
  return (
    <section ref={agenda} data-focus-place aria-label={t('calendar.agenda')} className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto min-w-0">
          <h2 tabIndex={-1} className="font-semibold focus:outline-none">
            {t('calendar.activities')}
          </h2>
          <p className={faintText}>
            {rangeLabel(dates, { t, locale })} · {t('calendar.activityCount', { count: entries.length })}
          </p>
        </div>
        <button
          type="button"
          className="min-h-11 cursor-pointer rounded-lg px-2 text-xs font-medium underline"
          aria-pressed={dates.range.kind === 'month'}
          onClick={dates.showWholeMonth}
        >
          {t('calendar.wholeMonth')}
        </button>
        <button
          type="button"
          className="min-h-11 cursor-pointer rounded-lg px-2 text-xs font-medium underline"
          aria-pressed={dates.range.kind === 'all'}
          onClick={dates.showAllDates}
        >
          {t('calendar.allDates')}
        </button>
      </div>
      {children}
      {!loading && !failed && !entries.length && <p className="text-sm">{t('calendar.noMatching')}</p>}
      <ul className="space-y-3">
        {entries.map((entry) => (
          <WorkEntryCard
            key={entry.id}
            entry={entry}
            gardenName={work.gardenName}
            loading={loading}
            disabled={disabled}
            onOpen={work.open}
            onRecord={isDueWork(entry, work.today) ? record : undefined}
          />
        ))}
      </ul>
    </section>
  );
}

// The day, else all dates, else the month the agenda covers.
function rangeLabel({ range, month }: CalendarDates, { t, locale }: { t: Translator; locale: string }) {
  if (range.kind === 'day') return formatDay(range.day, locale);
  if (range.kind === 'all') return t('calendar.allDates');
  return formatMonth(month, locale);
}
