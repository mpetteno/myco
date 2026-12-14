import type { DateRange } from '@/domain/advice/activityTiming';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { areaPlanFromBed } from '@/domain/layout/areaPlan';
import { parseDay } from '@/domain/records/gardenHistory';
import type { TranslationKey, Translator } from '@/shared/i18n/i18n';

import type { Suggestion } from './draftActivityPlan';
import type { TaskWork } from './taskWork';

export const greenManureProfiles = ['autumn', 'spring'] as const;
export type GreenManureProfile = (typeof greenManureProfiles)[number];
/** The advice on when to sow and when to cut, for each season of sowing. */
export const greenManureSowHelp = {
  autumn: 'greenManure.sowHelp.autumn',
  spring: 'greenManure.sowHelp.spring',
} as const satisfies Record<GreenManureProfile, TranslationKey>;
export const greenManureCutHelp = {
  autumn: 'greenManure.cutHelp.autumn',
  spring: 'greenManure.cutHelp.spring',
} as const satisfies Record<GreenManureProfile, TranslationKey>;
export type GreenManureDraft = {
  profile: GreenManureProfile;
  cutDate: string;
  nextCropDate?: string;
  cutDetails?: Partial<TaskWork> & { title: string; notes: string };
};
export type GreenManureCutInput = { profile: GreenManureProfile; sowingId?: string; nextCropDate?: string };
export type GreenManureCut = GreenManureCutInput & { sowingId: string };

export const greenManureMonths: Record<GreenManureProfile, readonly number[]> = {
  autumn: [9, 10, 11],
  spring: [3, 4, 5],
};

export function isGreenManureProfile(value: unknown): value is GreenManureProfile {
  return value === 'autumn' || value === 'spring';
}

export function greenManureCutWork(profile: GreenManureProfile, t: Translator) {
  const instructions = [t(greenManureCutHelp[profile]), t('greenManure.cutWork')];
  return {
    workRecap: instructions.join('\n'),
    workItems: instructions.map((text, index) => ({ id: `green-manure-cut-${index}`, text, done: false })),
  };
}

export function greenManureArea(garden: GardenDocument, activity: Suggestion) {
  if (
    activity.type !== 'planting' ||
    !activity.areaId ||
    !activity.changes?.some((change) => change.facet === 'crop' && change.after)
  )
    return;
  const bed = garden.beds.find((bed) => bed.id === activity.bedId);
  const area = bed && areaPlanFromBed(bed).areas.find((area) => area.id === activity.areaId);
  if (
    area?.kind === 'broadcast' &&
    area.purpose === 'green_manure' &&
    area.sowing.kind === 'mixture' &&
    area.sowing.mixture.id &&
    area.density > 0 &&
    area.densityUnit === 'g_m2'
  ) {
    return { ...area, mixture: area.sowing.mixture };
  }
}

export function greenManureCutWindow(profile: GreenManureProfile, sowingDay: string): DateRange | undefined {
  const sowing = parseDay(sowingDay);
  if (!sowing) return;
  const year = sowing.getUTCFullYear();
  if (profile === 'autumn') {
    const springYear = year + (sowing.getUTCMonth() >= 3 ? 1 : 0);
    if (springYear > 9999) return;
    const label = String(springYear).padStart(4, '0');
    return { start: `${label}-04-01`, end: `${label}-05-31` };
  }
  const after = (days: number) => {
    const day = new Date(sowing);
    day.setUTCDate(day.getUTCDate() + days);
    return day.getUTCFullYear() <= 9999 ? day.toISOString().slice(0, 10) : undefined;
  };
  const start = after(42);
  if (start) return { start, end: after(63) ?? '9999-12-31' };
}
