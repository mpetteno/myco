/*
 * How the plan calendar shows an entry, in its month and in its agenda: the name of its status
 * and the colours of its activity. An activity with no colour of its own is drawn in grey.
 */

import type { DraftCalendarActivity, CalendarEntryStatus } from '@/features/planning/types/draftPlanScreen';
import type { TranslationKey } from '@/shared/i18n/i18n';

/** The name of each status an entry can have. */
export const entryStatusLabels = {
  draft: 'timeline.calendarDraftSelection',
  suggested: 'timeline.calendarSuggested',
  undated: 'timeline.calendarUndated',
  scheduled: 'timeline.activityScheduled',
  completed: 'timeline.completed',
  cancelled: 'timeline.cancelled',
} as const satisfies Record<CalendarEntryStatus, TranslationKey>;

/** The border, fill and text of the activities drawn in a colour of their own. */
export const entryActivityColors: Partial<Record<DraftCalendarActivity, string>> = {
  seedbed_sowing:
    'border-violet-500 bg-violet-100 text-violet-950 dark:border-violet-400 dark:bg-violet-950 dark:text-violet-100',
  direct_sowing: 'border-cyan-600 bg-cyan-100 text-cyan-950 dark:border-cyan-400 dark:bg-cyan-950 dark:text-cyan-100',
  transplant: 'border-rose-500 bg-rose-100 text-rose-950 dark:border-rose-400 dark:bg-rose-950 dark:text-rose-100',
};
