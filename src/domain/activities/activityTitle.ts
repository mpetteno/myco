import { MAX_TITLE_LENGTH } from '@/domain/fieldLimits';

import type { ActivityType } from './workModel';

export function isPreparationActivity(type: ActivityType): type is 'layout' | 'prepare_ground' {
  return type === 'layout' || type === 'prepare_ground';
}

export function activityTitle(name: string, crop: string | undefined, area: string | undefined): string {
  return [name, crop, area].filter(Boolean).join(' · ').slice(0, MAX_TITLE_LENGTH);
}
