import { formatWindows } from '@/domain/catalogue/calendarMonths';
import type { PlantCalendarEntry, ReferenceTablesWithCrops } from '@/domain/catalogue/referenceModel';
import { activeInMonth, entryWindows } from '@/features/catalogue/growing-calendar/utils/growingCalendar';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { referenceText } from '@/features/catalogue/reference/utils/referenceText';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { AnnualMonthStrip } from './AnnualMonthStrip';

type Props = {
  entry: PlantCalendarEntry;
  data: ReferenceTablesWithCrops;
  /** Whether the entry is listed under a cultivar, which says if it is the cultivar's own. */
  forCultivar: boolean;
  annual: boolean;
};

export function CalendarEntryItem({ entry, data, forCultivar, annual }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const windows = formatWindows(entryWindows(data, entry), locale) || t('catalogue.noWindows');
  const notes = display.field('plant_calendar_entries', { id: entry.id }, 'notes', String(entry.notes ?? ''));
  return (
    <li className="space-y-1 border-t border-stone-100 pt-3 dark:border-stone-800">
      <p className="text-sm font-medium">
        {referenceText(t, String(entry.activity))} · {referenceText(t, String(entry.planting_method))}
        {forCultivar && (
          <span className="ml-2 text-xs text-stone-500">
            {entry.cultivar_id ? t('seasonal.varietyOverride') : t('seasonal.inherited')}
          </span>
        )}
      </p>
      <p className="text-sm">{windows}</p>
      {annual && <AnnualMonthStrip label={windows} isActive={(month) => activeInMonth(data, entry, month)} />}
      {notes && <p className="text-sm whitespace-pre-wrap text-stone-600 dark:text-stone-400">{notes}</p>}
    </li>
  );
}
