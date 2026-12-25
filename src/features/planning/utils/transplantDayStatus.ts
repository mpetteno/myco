/*
 * Reading a card's transplant days: the mark a calendar day gets for each status. The name of a
 * status is in statusLabels.ts. The marks are the position picker's, so a sign means one thing on the card. They are
 * grouped by date with `entriesByDate` (shared/units/days.ts).
 */

import type { TransplantDay } from '@/features/planning/types/transplantDays';

import { positionMarks } from './positionMarks';

const marks = {
  draft: positionMarks.assigned.mark,
  planned: positionMarks.scheduled.mark,
  completed: positionMarks.planted.mark,
  cancelled: '–',
} as const satisfies Record<TransplantDay['status'], string>;

/** The mark of each status, in the order the legend explains them. */
export const statusMarks = [
  ['draft', marks.draft],
  ['planned', marks.planned],
  ['completed', marks.completed],
  ['cancelled', marks.cancelled],
] as const;

/** A calendar day's mark: scheduled, then done, then draft, then cancelled. */
export function dayMark(entries: readonly TransplantDay[]): string {
  const has = (status: TransplantDay['status']) => entries.some((entry) => entry.status === status);
  if (has('planned')) return marks.planned;
  if (has('completed')) return marks.completed;
  return has('draft') ? marks.draft : marks.cancelled;
}

/** How many plants a transplant moves: the recorded count once done, else its positions. */
export function dayCount(entry: TransplantDay): number {
  return entry.completedCount ?? entry.batch.positions.length;
}
