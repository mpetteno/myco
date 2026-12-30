/*
 * What the closed card of one activity of a plan says under its title: the day of a draft, and the day
 * and the status of an activity that is scheduled, done or cancelled.
 */

import type { PlanItem } from '@/domain/activities/draftActivities';
import type { I18n } from '@/shared/i18n/i18n';
import { formatDay } from '@/shared/units/days';

import { statusLabels } from './statusLabels';

/** The day of an activity, with its status once it is on the calendar. */
export function itemSummary(item: PlanItem, { t, locale }: I18n): string {
  if (item.kind === 'draft')
    return item.row.plannedDate ? formatDay(item.row.plannedDate, locale) : t('planning.undated');
  return `${formatDay(item.activity.completedDate ?? item.activity.date, locale)} · ${t(statusLabels[item.kind])}`;
}
