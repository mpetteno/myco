/*
 * Turns a line of the plan into what the plan calendar draws: its day, its beds and areas by
 * name, and whether it is a draft, a proposal, scheduled, done or cancelled. A draft without
 * a date takes the suggested day when one is given.
 */

import type { ActivityReview, WorkPlace } from '@/domain/activities/activityProposals';
import { scopeLabel } from '@/domain/activities/activityProposals';
import { itemDetails, itemProposal } from '@/domain/activities/draftActivities';
import type { PlanItem } from '@/domain/activities/draftActivities';
import { plantingActivity } from '@/domain/activities/draftActivityTiming';
import type { DraftSource } from '@/domain/activities/drafts';
import type { DraftCalendarEntry } from '@/features/planning/types/draftPlanScreen';
import type { Translator } from '@/shared/i18n/i18n';

/** The garden and plan an entry is named in, and the language of its names. */
export type EntryScope = {
  readonly garden: DraftSource['garden'];
  readonly base: ActivityReview['base'];
  readonly t: Translator;
};

export function planCalendarEntry(
  item: PlanItem,
  { garden, base, t }: EntryScope,
  suggestedDate?: string,
): DraftCalendarEntry {
  const activity = itemProposal(item);
  const scoped = (place: WorkPlace) => scopeLabel(garden, base, place, t);
  const sources =
    activity.type === 'seedbed_sowing' ? (activity.seedbedLines?.flatMap((line) => line.sources) ?? []) : [];
  const beds = sources.length
    ? sources.map(({ bedId }) => scoped({ bedId }))
    : [
        activity.type === 'seedbed_sowing'
          ? t('seedbed.title')
          : scoped({ bedId: activity.bedId, bedName: activity.bedName }),
      ];
  const scopes = sources.length
    ? sources.map(({ bedId, areaId }) => scoped({ bedId, areaId }))
    : [activity.type === 'seedbed_sowing' ? t('seedbed.title') : scoped(activity)];
  const common = {
    id: item.id,
    activityId: item.id,
    title: itemDetails(item).title,
    beds: [...new Set(beds)],
    scopes: [...new Set(scopes)],
    activity: plantingActivity(activity) === 'direct_sowing' ? ('direct_sowing' as const) : activity.type,
  };
  if (item.kind === 'draft') {
    return {
      ...common,
      date: item.row.plannedDate || suggestedDate,
      status: draftStatus(item.row.plannedDate, suggestedDate),
    };
  }
  return { ...common, date: item.activity.completedDate ?? item.activity.date, status: item.kind };
}

// A draft with a date is a draft; without one it shows the suggested day, or no day at all.
function draftStatus(plannedDate: string, suggestedDate: string | undefined): DraftCalendarEntry['status'] {
  if (plannedDate) return 'draft';
  return suggestedDate ? 'suggested' : 'undated';
}
