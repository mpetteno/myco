/*
 * When the crops of an idea can go in from the day asked about, as the idea shows it: the next
 * window of each way of starting each crop, or for a seed mixture the next one its crops share.
 * See docs/suggestions.md, "Groups of ideas".
 */

import { recommendActivityTiming, regionalGrowingWindow } from '@/domain/advice/activityTiming';
import type { DateRange, PlantingActivity } from '@/domain/advice/activityTiming';
import type { PlantingSuggestion } from '@/domain/advice/suggestionCandidates';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';

/** What the windows of an idea are read from. */
export type WindowContext = {
  readonly references: ReferenceTablesWithCrops | null;
  readonly location?: GardenLocation;
  readonly date: string;
  readonly broadcast?: boolean;
};

export type IdeaWindow = { readonly key: string; readonly activity: PlantingActivity; readonly range: DateRange };

export type IdeaWindows = {
  readonly windows: readonly IdeaWindow[];
  /** The crops of a mixture share no month to be sown in. */
  readonly noShared: boolean;
};

export function ideaWindows(
  candidate: PlantingSuggestion,
  { references, location, date, broadcast }: WindowContext,
): IdeaWindows {
  // A mixture is sown in one go, directly, in the months its crops share: none of them is named.
  if (candidate.category === 'green_manure') {
    const { regional, issue } = recommendActivityTiming(
      { references, location },
      { crops: candidate.crops, activity: 'direct_sowing', from: date },
    );
    const windows = regional ? [{ key: 'mixture', activity: 'direct_sowing' as const, range: regional }] : [];
    return { windows, noShared: issue === 'noSharedWindow' };
  }
  // What is sown broadcast is sown directly; an idea that can take rows there can be transplanted too.
  const activities: PlantingActivity[] =
    broadcast && candidate.action?.sowing !== 'rows'
      ? ['direct_sowing']
      : ['direct_sowing', 'seedbed_sowing', 'transplant'];
  const windows = candidate.crops.flatMap((crop) =>
    activities.flatMap((activity) => {
      const [range] = regionalGrowingWindow({ references, location }, crop, activity, date).windows;
      return range ? [{ key: JSON.stringify([cropSelectionKey(crop), activity]), activity, range }] : [];
    }),
  );
  return { windows, noShared: false };
}
