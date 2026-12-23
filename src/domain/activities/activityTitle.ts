/*
 * The title the planner gives an activity: its name, crop and area joined by " · " and cut to
 * the length a title may have. Laying out and preparing ground both count as preparation.
 */

import { MAX_TITLE_LENGTH } from '@/domain/fieldLimits';

import type { ActivityType } from './activities';

export function isPreparationActivity(type: ActivityType): type is 'layout' {
  return type === 'layout';
}

export function activityTitle(name: string, crop: string | undefined, area: string | undefined): string {
  return [name, crop, area].filter(Boolean).join(' · ').slice(0, MAX_TITLE_LENGTH);
}
