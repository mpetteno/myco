/*
 * Where an activity is, as the lists of work show it: its bed, a recorded bed whose name is gone,
 * or the whole garden, and its area's number.
 */

import type { Translator } from '@/shared/i18n/i18n';

/** The bed and area an activity is about. */
export type ActivityPlace = {
  readonly bedName: string | undefined;
  readonly bedId: string | undefined;
  readonly areaNumber: number | undefined;
};

/** "Bed A · Area 2", "Recorded bed" or "Whole garden". */
export function activityPlaceLabel({ bedName, bedId, areaNumber }: ActivityPlace, t: Translator): string {
  const bed = bedName ?? (bedId ? t('calendar.recordedBed') : t('activity.wholeGarden'));
  return areaNumber ? `${bed} · ${t('editor.areaNumber', { number: areaNumber })}` : bed;
}
