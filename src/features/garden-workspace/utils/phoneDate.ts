/*
 * A day as the phone screens write it: the medium date of the person's language, or the text
 * itself when it is not a day.
 */

import { parseDay } from '@/domain/records/gardenHistory';

export function phoneDate(day: string, locale: string): string {
  const date = parseDay(day);
  return date ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(date) : day;
}
