/*
 * Turns a line of the plan into what the plan calendar draws: its day, its beds and areas by
 * name, and whether it is a draft, a suggestion, scheduled, done or cancelled. A draft without
 * a date takes the suggested day when one is given.
 */

import type { ActivityReview } from '@/domain/activities/draftActivityPlan';
import { scopeLabel } from '@/domain/activities/draftActivityPlan';
import { plantingActivity } from '@/domain/activities/draftActivityTiming';
import type { DraftSource } from '@/domain/activities/gardenTimeline';
import { itemActivity } from '@/domain/activities/plannerRows';
import type { PlanItem } from '@/domain/activities/plannerRows';
import type { DraftCalendarEntry } from '@/features/planning/components/DraftCalendar';

export function planCalendarEntry(
  item: PlanItem,
  garden: DraftSource['garden'],
  base: ActivityReview['base'],
  t: Parameters<typeof scopeLabel>[3],
  suggestedDate?: string,
): DraftCalendarEntry {
  const activity = itemActivity(item);
  const scoped = (bedId?: string, areaId?: string) => scopeLabel(garden, base, { bedId, areaId }, t);
  const sources =
    activity.type === 'seedbed_sowing' ? (activity.seedbedPlan?.flatMap((line) => line.sources) ?? []) : [];
  const beds = sources.length
    ? sources.map((source) => scoped(source.bedId))
    : [activity.type === 'seedbed_sowing' ? t('seedbed.title') : scoped(activity.bedId)];
  const scopes = sources.length
    ? sources.map((source) => scoped(source.bedId, source.areaId))
    : [activity.type === 'seedbed_sowing' ? t('seedbed.title') : scoped(activity.bedId, activity.areaId)];
  const common = {
    id: item.id,
    activityId: item.id,
    title: item.row.title,
    beds: [...new Set(beds)],
    scopes: [...new Set(scopes)],
    activity: plantingActivity(activity) === 'direct_sowing' ? ('direct_sowing' as const) : activity.type,
  };
  if (item.kind === 'draft') {
    return {
      ...common,
      date: item.row.plannedDate || suggestedDate,
      status: item.row.plannedDate ? 'draft' : suggestedDate ? 'suggested' : 'undated',
    };
  }
  return { ...common, date: item.row.completedDate ?? item.row.date, status: item.kind };
}
