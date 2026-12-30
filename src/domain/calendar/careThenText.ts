/*
 * The second step of a care done in two, in words: on its day when that is known, else its days
 * after the first, or at the end of the season. See docs/activities.md, "Care after planting".
 */

import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import type { CareRule } from '@/domain/catalogue/referenceTables';
import type { Translator } from '@/shared/i18n/i18n';
import { formatDay } from '@/shared/units/days';

/** "Then: take the fleece off · 25 Apr", for a rule that names its second step. */
export function careThenText(
  rule: CareRule,
  { t, locale, display }: { readonly t: Translator; readonly locale: string; readonly display: CatalogueText },
  date?: string,
): string {
  const name = display.field('care_rules', { id: rule.id }, 'then_name', rule.then_name ?? '');
  if (date) return t('care.thenOn', { name, date: formatDay(date, locale) });
  if (rule.then_days === null) return t('care.thenAtSeasonEnd', { name });
  return t('care.thenAfter', { name, count: rule.then_days });
}
