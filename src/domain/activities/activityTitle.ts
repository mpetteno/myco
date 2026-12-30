/*
 * The title the planner gives an activity: its name, crop, area and turn joined by " · " and cut to
 * the length a title may have. The area is written as the mark of its number (`areaMark.ts`).
 * Laying out and preparing ground both count as preparation.
 */

import { MAX_TITLE_LENGTH } from '@/domain/fieldLimits';

import type { ActivityType } from './activities';
import { markedText } from './areaMark';

export function isPreparationActivity(type: ActivityType): type is 'layout' {
  return type === 'layout';
}

/**
 * The title made of `parts`, those it has: what is done, the crop, the area and the turn or the
 * layer. `numbers` are those of the areas it names by their mark: a title too long with them is cut
 * as it is shown, and written with them.
 */
export function activityTitle(parts: readonly (string | undefined)[], numbers?: string): string {
  return markedText(parts.filter(Boolean).join(' · '), numbers, (title) => title.slice(0, MAX_TITLE_LENGTH));
}
