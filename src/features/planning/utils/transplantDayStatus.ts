/*
 * Reading a card's transplant days: the label of each status and the mark a calendar day
 * gets. They are grouped by date with `entriesByDate` (shared/units/days.ts).
 */

import type { TransplantDay } from '@/features/planning/types/transplantDays';
import type { TranslationKey } from '@/shared/i18n/i18n';

/** The label of a transplant's status. */
export function dayStatusLabel(status: TransplantDay['status']): TranslationKey {
  switch (status) {
    case 'planned':
      return 'timeline.activityScheduled';
    case 'completed':
      return 'timeline.completed';
    case 'cancelled':
      return 'timeline.cancelled';
    default:
      return 'timeline.calendarDraftSelection';
  }
}

/** A calendar day's mark: scheduled, then done, then draft, then cancelled. */
export function dayMark(entries: readonly TransplantDay[]): string {
  if (entries.some((entry) => entry.status === 'planned')) return '●';
  if (entries.some((entry) => entry.status === 'completed')) return '✓';
  if (entries.some((entry) => entry.status === 'draft')) return '○';
  return '–';
}

/** How many plants a transplant moves: the recorded count once done, else its positions. */
export function dayCount(entry: TransplantDay): number {
  return entry.completedCount ?? entry.batch.positions.length;
}
