/*
 * Reading a card's transplant days: grouped by date, the label of each status and the
 * mark a calendar day gets.
 */

import type { TransplantDay } from '@/features/planning/types/transplantDays';
import type { TranslationKey } from '@/shared/i18n/i18n';

/** The card's transplants by date; undated ones are left out. */
export function daysByDate(dates: readonly TransplantDay[]): Map<string, TransplantDay[]> {
  const byDate = new Map<string, TransplantDay[]>();
  for (const entry of dates) {
    if (!entry.date) continue;
    const entries = byDate.get(entry.date) ?? [];
    entries.push(entry);
    byDate.set(entry.date, entries);
  }
  return byDate;
}

/** The label of a transplant's status. */
export function dayStatus(status: TransplantDay['status']): TranslationKey {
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
