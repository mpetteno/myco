import type { WorkEntry } from '@/domain/activities/workModel';
import type { HarvestCalendar } from '@/features/calendar/hooks/useHarvestCalendar';
import type { CalendarDates } from '@/features/calendar/types/workCalendar';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { faintText } from '@/shared/ui/classNames';
import { formatDay, parseDay } from '@/shared/units/days';

import { HarvestAgenda } from './HarvestAgenda';
import { WorkEntryCard } from './WorkEntryCard';

type Props = {
  dates: CalendarDates;
  entries: readonly WorkEntry[];
  status: { loading: boolean; error: string; disabled: boolean };
  harvest?: HarvestCalendar;
  showGarden: boolean;
  gardenName: (id: string) => string;
  onOpen: (entry: WorkEntry) => void;
};

export function WorkAgenda({ dates, entries, status, harvest, showGarden, gardenName, onOpen }: Props) {
  const { t, locale } = useI18n();
  return (
    <section aria-label={t('calendar.agenda')} className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto min-w-0">
          <h2 className="font-semibold">{t('calendar.activities')}</h2>
          <p className={faintText}>
            {rangeLabel(dates, { t, locale })} ·{' '}
            {t(entries.length === 1 ? 'calendar.activityCount' : 'calendar.activitiesCount', {
              count: entries.length.toLocaleString(locale),
            })}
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
      {harvest && <HarvestAgenda harvest={harvest} showGarden={showGarden} />}
      {!status.loading && !status.error && !entries.length && <p className="text-sm">{t('calendar.noMatching')}</p>}
      <ul className="space-y-3">
        {entries.map((entry) => (
          <WorkEntryCard
            key={entry.id}
            entry={entry}
            gardenName={gardenName}
            loading={status.loading}
            disabled={status.disabled}
            onOpen={onOpen}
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
  return parseDay(`${month}-01`)!.toLocaleDateString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
}
