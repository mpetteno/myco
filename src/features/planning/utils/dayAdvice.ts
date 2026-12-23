/*
 * What the date advice says of a day, the same on every calendar where a date is picked: the
 * suggested day first, then a possible one, then any day inside the regional window. The days
 * of a calendar and its legend both read it here. See docs/appearance.md, "The colours of a day".
 */

import { isRecommendedDay, isRegionalDay } from '@/domain/advice/activityTiming';
import type { ActivityTiming, DateRange } from '@/domain/advice/activityTiming';
import type { DayTone, LegendEntry } from '@/features/calendar/types/monthGrid';
import type { TranslationKey, Translator } from '@/shared/i18n/i18n';

/** What each tone says of a day. */
export const toneLabels = {
  possible: 'planning.possibleDays',
  suggested: 'planning.suggestedDays',
  regional: 'planning.regionalDays',
} as const satisfies Record<DayTone, TranslationKey>;

/** What the advice says of `day`: nothing without advice, or outside it. */
export function dayAdvice(day: string, timing: ActivityTiming | undefined): DayTone | undefined {
  if (!timing) return undefined;
  if (day === timing.suggestedDay) return 'suggested';
  if (isRecommendedDay(timing, day)) return 'possible';
  return isRegionalDay(timing, day) ? 'regional' : undefined;
}

/** The legend of the days the advice colours. */
export function adviceLegend(timing: ActivityTiming | undefined, t: Translator): LegendEntry[] {
  if (!timing) return [];
  const tones: DayTone[] = [];
  if (timing.recommended.length) tones.push('possible');
  if (timing.suggestedDay) tones.push('suggested');
  if (timing.regional && !coveredBy(timing.recommended, timing.regional)) tones.push('regional');
  return tones.map((tone) => ({ tone, label: t(toneLabels[tone]) }));
}

// Every day of the window is a possible one, so no day is drawn as only inside it.
const coveredBy = (ranges: readonly DateRange[], { start, end }: DateRange): boolean =>
  ranges.some((range) => range.start <= start && range.end >= end);
