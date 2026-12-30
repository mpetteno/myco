/*
 * When a care rule is due, in words: its days from planting, how often it comes back, its last
 * day and its season. A rule without any of them is advice. A mulch rule says when its mulch is
 * laid: a sheet before the planting, a loose material so many days after it.
 * See docs/catalogues.md, "Care after planting".
 */

import { formatWindows } from '@/domain/catalogue/calendarMonths';
import { mulchAdviceLabels, mulchFormLabels } from '@/domain/catalogue/referenceOptions';
import type { CareRule } from '@/domain/catalogue/referenceTables';
import type { Translator } from '@/shared/i18n/i18n';

/** The timing of a care rule: each part is empty when the rule does not have it. */
export type CareTiming = Pick<CareRule, 'start_days' | 'repeat_days' | 'end_days' | 'start_month' | 'end_month'>;

/** What a mulch rule says of when: with its timing, whether to mulch, laid as what, and its days after a sowing. */
export type MulchTiming = CareTiming & Pick<CareRule, 'mulch_advice' | 'mulch_form' | 'sowing_start_days'>;

/** `timing` in words, in the language of `t`. */
export function careTimingText(timing: CareTiming, t: Translator, locale: string): string {
  const { start_days: start, repeat_days: repeat, end_days: end, start_month: from, end_month: to } = timing;
  const first = start === 0 ? t('catalogue.careOnPlantingDay') : start && t('catalogue.careFromDay', { days: start });
  const days = [
    first,
    repeat && t('catalogue.careEvery', { days: repeat }),
    end && t('catalogue.careUntilDay', { days: end }),
  ].filter(Boolean);
  const season = from && to ? formatWindows([{ start_month: from, end_month: to }], locale) : '';
  const text = [days.join(', '), season].filter(Boolean).join(' · ');
  return text ? text.charAt(0).toLocaleUpperCase(locale) + text.slice(1) : t('catalogue.careAdviceOnly');
}

/** When a mulch rule says to lay its mulch, in words; nothing for one that says better without. */
export function mulchTimingText(rule: MulchTiming, t: Translator, locale: string): string {
  if (rule.mulch_advice === 'avoid') return '';
  const { start_month: from, end_month: to, end_days: end } = rule;
  const days = rule.mulch_form === 'sheet' ? [t('catalogue.mulchBeforePlanting')] : looseDays(rule, t);
  const season = from && to ? formatWindows([{ start_month: from, end_month: to }], locale) : '';
  const text = [[...days, end && t('catalogue.careUntilDay', { days: end })].filter(Boolean).join(', '), season]
    .filter(Boolean)
    .join(' · ');
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

/** A mulch rule on one line: whether to mulch, laid as what, and when. */
export function mulchRuleText(rule: MulchTiming, t: Translator, locale: string): string {
  const advice = rule.mulch_advice ?? 'advised';
  const form = advice !== 'avoid' && rule.mulch_form ? t(mulchFormLabels[rule.mulch_form]) : '';
  return [t(mulchAdviceLabels[advice]), form, mulchTimingText(rule, t, locale)].filter(Boolean).join(' · ');
}

// The wait of a loose mulch: one for any planting, or one after a transplant and another after a sowing.
function looseDays({ start_days: transplant, sowing_start_days: sowing }: MulchTiming, t: Translator): string[] {
  const days = transplant ?? 0;
  if (sowing == null || sowing === days)
    return [days ? t('catalogue.careFromDay', { days }) : t('catalogue.mulchFromPlanting')];
  return [
    days ? t('catalogue.mulchAfterTransplant', { days }) : t('catalogue.mulchAtTransplant'),
    sowing ? t('catalogue.mulchAfterSowing', { days: sowing }) : t('catalogue.mulchAtSowing'),
  ];
}
