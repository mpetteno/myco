/*
 * A row of care in words: its crops, each bed with its areas, when it is due and when it was
 * last done. See docs/activities.md, "Care after planting".
 */

import type { CareAdviceRow, CareRow, CareRowBed } from '@/domain/calendar/careDue';
import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import { areaNumberList } from '@/domain/layout/areaOrder';
import type { Translator } from '@/shared/i18n/i18n';
import { formatList } from '@/shared/i18n/lists';
import { formatDay } from '@/shared/units/days';

/** The words a row is written with. */
export type CareWords = { readonly t: Translator; readonly locale: string; readonly display: CatalogueText };

/** The name of the row's care, in the reader's language: of its second step, the name of that step. */
export function careName(
  { rule, step }: Pick<CareRow, 'rule'> & Partial<Pick<CareRow, 'step'>>,
  { display }: Pick<CareWords, 'display'>,
): string {
  if (step === 2 && rule.then_name) return display.field('care_rules', { id: rule.id }, 'then_name', rule.then_name);
  return display.field('care_rules', { id: rule.id }, 'name', rule.name);
}

/** The crops of the row; with their cultivar when the rule is written for a cultivar. */
export function careCropsText(
  { rule, crops }: Pick<CareAdviceRow, 'rule' | 'crops'>,
  { display, locale }: CareWords,
): string {
  const name = (crop: CareAdviceRow['crops'][number]) =>
    rule.cultivar_id
      ? display.crop(crop)
      : display.name('crops', { id: crop.id, version: crop.typeVersion, name: crop.name });
  return formatList(crops.map(name), locale);
}

/** "Bed A · areas 1 and 3". */
export function carePlaceText(
  { name, areas }: Pick<CareRowBed, 'name' | 'areas'>,
  { t, locale }: Pick<CareWords, 't' | 'locale'>,
): string {
  const numbers = areaNumberList(
    areas.map(({ number }) => number),
    locale,
  );
  return t('care.place', { bed: name, count: areas.length, numbers });
}

/** "To do", "Next: 21 Jun" or "In the calendar · 21 Jun". */
export function careStateText({ state, date }: Pick<CareRow, 'state' | 'date'>, { t, locale }: CareWords): string {
  if (state === 'due') return t('care.stateDue');
  return t(state === 'planned' ? 'care.statePlanned' : 'care.stateUpcoming', { date: formatDay(date, locale) });
}

/** "21 Jun" for a care asked once, "21 Jun, then every 7 days" for one that repeats. */
export function careWhenText({ rule, date }: Pick<CareRow, 'rule' | 'date'>, { t, locale }: CareWords): string {
  const day = formatDay(date, locale);
  return rule.repeat_days === null ? day : t('care.thenEvery', { date: day, count: rule.repeat_days });
}

/** When the care was last done and on how many days of this year; empty when it never was. */
export function careHistoryText(
  { lastDone, timesThisYear }: Pick<CareRow, 'lastDone' | 'timesThisYear'>,
  { t, locale }: CareWords,
): string {
  if (!lastDone) return '';
  const last = t('care.lastDone', { date: formatDay(lastDone, locale) });
  return timesThisYear ? `${last} · ${t('care.timesThisYear', { count: timesThisYear })}` : last;
}
