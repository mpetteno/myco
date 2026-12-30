/*
 * The advice of a mulch work in words: the days advised for one of its crops, with the planting
 * they are counted from, and each way the work goes against the advice.
 * See docs/activities.md, "Advice on mulching".
 */

import type { MulchCropAdvice, MulchWarning } from '@/domain/activities/mulchWork';
import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import type { MulchForm } from '@/domain/catalogue/referenceOptions';
import type { TranslationKey, Translator } from '@/shared/i18n/i18n';
import { LAST_DAY, formatDay, formatDayRange } from '@/shared/units/days';

/** The words the advice is written with. */
export type MulchWords = { readonly t: Translator; readonly locale: string; readonly display: CatalogueText };

// What a crop is said to want when the layers of the work are laid as the other.
const wantedLabels = {
  sheet: 'mulch.adviceWantsSheet',
  loose: 'mulch.adviceWantsLoose',
} as const satisfies Record<MulchForm, TranslationKey>;

/**
 * The days the layers of the work are advised for a crop: a range, or the first day alone when
 * they can be laid for as long as the crop stands. Empty when no rule of the crop gives these
 * layers a day: it is better without, wants the other form, or was planted out of the rule's season.
 */
export function mulchDaysText({ rules, wanted, planting, days }: MulchCropAdvice, { t, locale }: MulchWords): string {
  if (wanted || rules.every((rule) => rule.mulch_advice === 'avoid')) return '';
  if (!planting) return t('mulch.adviceNoPlanting');
  if (!days) return '';
  const advised =
    days.end === LAST_DAY
      ? t('mulch.adviceFrom', { date: formatDay(days.start, locale) })
      : t('mulch.adviceDays', { range: formatDayRange(days.start, days.end, locale) });
  return `${advised} · ${t('mulch.adviceCounted', { date: formatDay(planting.day, locale) })}`;
}

/** One way a mulch work goes against the advice of a crop. */
export function mulchWarningText(warning: MulchWarning, { t, locale, display }: MulchWords): string {
  const crop = display.crop(warning.crop);
  if (warning.kind === 'avoid') return t('mulch.adviceAvoid', { crop });
  if (warning.kind === 'form') return t(wantedLabels[warning.wanted], { crop });
  return t(warning.kind === 'early' ? 'mulch.adviceEarly' : 'mulch.adviceLate', {
    crop,
    date: formatDay(warning.day, locale),
  });
}
