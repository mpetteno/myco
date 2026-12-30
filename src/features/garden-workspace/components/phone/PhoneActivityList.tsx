import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import { activityPlaceLabel } from '@/features/calendar/utils/activityPlace';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatDay } from '@/shared/units/days';

export function PhoneActivityList({
  entries,
  onOpen,
}: {
  entries: readonly CalendarEntry[];
  onOpen: (entry: CalendarEntry) => void;
}) {
  const { t, locale } = useI18n();
  return (
    <ul className="space-y-2">
      {entries.map((entry) => (
        <li key={entry.id}>
          <button
            type="button"
            onClick={() => onOpen(entry)}
            className="flex min-h-12 w-full min-w-0 cursor-pointer items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700 dark:border-stone-700 dark:bg-stone-900 dark:focus-visible:outline-green-400"
          >
            <span className="min-w-0 space-y-1">
              <strong className="block leading-snug break-words">{entry.title}</strong>
              <span className="block text-sm break-words text-stone-600 dark:text-stone-300">
                {formatDay(entry.date, locale)} ·{' '}
                {activityPlaceLabel(
                  { bedName: entry.bedName, bedId: entry.bedId, areaNumber: entry.activity?.areaNumber },
                  t,
                )}
              </span>
            </span>
            <span aria-hidden="true" className="shrink-0 text-lg text-green-800 dark:text-green-400">
              ›
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
