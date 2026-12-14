/* Formats a day of the draft history in the reader's language. */

import { parseDay } from '@/domain/records/gardenHistory';
import { useI18n } from '@/shared/i18n/I18nProvider';

export function useHistoryDate(): (value: string) => string {
  const { locale } = useI18n();
  const format = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return (value: string) => {
    const date = parseDay(value);
    return date ? format.format(date) : value;
  };
}
