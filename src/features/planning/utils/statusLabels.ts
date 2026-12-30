/*
 * The name of each status an activity has in the planner: on its card, in the lists by bed, in
 * the plan calendar and on the days of a transplant. A view reads the statuses its entries have.
 */

import type { CalendarEntryStatus } from '@/features/planning/types/draftPlanScreen';
import type { TransplantDay } from '@/features/planning/types/transplantDays';
import type { TranslationKey } from '@/shared/i18n/i18n';

export const statusLabels = {
  draft: 'planning.calendarDraft',
  suggested: 'planning.calendarSuggested',
  undated: 'planning.undated',
  scheduled: 'planning.scheduled',
  // The day of a transplant is planned where a card, a list and the calendar say scheduled.
  planned: 'planning.scheduled',
  completed: 'activity.status.completed',
  cancelled: 'activity.status.cancelled',
} as const satisfies Record<CalendarEntryStatus | TransplantDay['status'], TranslationKey>;
