/*
 * Green manure in a plan: a broadcast area sown with a seed mixture at a density in g/m², and the
 * cut that ends it. The cut is expected in April or May after an autumn sowing, and six to nine
 * weeks after a spring one. See docs/activities.md, "Green manure".
 */

import type { DateRange } from '@/domain/advice/activityTiming';
import type { SeedMixtureSnapshot } from '@/domain/catalogue/seedMixture';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { BroadcastArea } from '@/domain/layout/areaPlan';
import { areaPlanFromBed } from '@/domain/layout/areaPlan';
import type { TranslationKey, Translator } from '@/shared/i18n/i18n';
import { isObject } from '@/shared/types/isObject';
import { isOneOf } from '@/shared/types/isOneOf';
import {
  addDays,
  addDaysOrLast,
  firstDayOfMonth,
  lastDayOfMonth,
  monthNumberOf,
  parseDay,
  yearOf,
} from '@/shared/units/days';

import type { ActivityProposal } from './activityProposals';
import type { ActivityWork } from './activityWork';
import { numberedLineKey, writtenItems } from './workItems';

/** The seasons a green manure is sown in, for a plan of when to cut it. */
export const greenManureProfiles = ['autumn', 'spring'] as const;

export type GreenManureProfile = (typeof greenManureProfiles)[number];

/** How a profile is named where it is chosen. */
export const greenManureProfileLabels = {
  autumn: 'greenManure.autumn',
  spring: 'greenManure.spring',
} as const satisfies Record<GreenManureProfile, TranslationKey>;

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
  readonly profile: GreenManureProfile;
  readonly cutDate: string;
  readonly nextCropDate?: string;
  readonly cutDetails?: Partial<ActivityWork> & { readonly title: string; readonly notes: string };
};

export type GreenManureCutInput = {
  readonly profile: GreenManureProfile;
  readonly sowingId?: string;
  readonly nextCropDate?: string;
};

export type GreenManureCut = GreenManureCutInput & { readonly sowingId: string };

export const greenManureMonths: Record<GreenManureProfile, readonly number[]> = {
  // oxlint-disable-next-line no-magic-numbers -- months of the year: September to November
  autumn: [9, 10, 11],
  // oxlint-disable-next-line no-magic-numbers -- months of the year: March to May
  spring: [3, 4, 5],
};

/** An area sown with a green manure mixture, with that mixture at hand. */
export type GreenManureArea = BroadcastArea & { readonly mixture: SeedMixtureSnapshot };

// An autumn mixture is cut in April or May: of the year after, when it is sown from April on.
const AUTUMN_CUT_FIRST_MONTH = 4;
const AUTUMN_CUT_LAST_MONTH = 5;

// A spring mixture is cut six to nine weeks after it is sown.
const SPRING_CUT_EARLIEST_DAYS = 42;

const SPRING_CUT_LATEST_DAYS = 63;

// The step the lines of a cut are named by.
const CUT_STEP = 'green-manure-cut';

/** Whether a stored value is a cut of green manure: its profile, the sowing it ends and the next crop's day. */
export function validGreenManureCut(value: unknown): value is GreenManureCut {
  return (
    isObject(value) &&
    isOneOf(greenManureProfiles, value.profile) &&
    typeof value.sowingId === 'string' &&
    (value.nextCropDate === undefined || typeof value.nextCropDate === 'string')
  );
}

export function greenManureCutWork(profile: GreenManureProfile, t: Translator): ActivityWork {
  const instructions = [t(greenManureCutHelp[profile]), t('greenManure.cutWork')];
  return {
    workRecap: '',
    workItems: writtenItems(instructions.map((text, index) => ({ key: numberedLineKey(CUT_STEP, index), text }))),
  };
}

export function greenManureArea(garden: GardenDocument, activity: ActivityProposal): GreenManureArea | undefined {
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
  return undefined;
}

export function greenManureCutWindow(profile: GreenManureProfile, sowingDay: string): DateRange | undefined {
  if (!parseDay(sowingDay)) return;
  if (profile === 'autumn') {
    const cutYear = Number(yearOf(sowingDay)) + (monthNumberOf(sowingDay) >= AUTUMN_CUT_FIRST_MONTH ? 1 : 0);
    const end = lastDayOfMonth(cutYear, AUTUMN_CUT_LAST_MONTH);
    return end ? { start: firstDayOfMonth(cutYear, AUTUMN_CUT_FIRST_MONTH), end } : undefined;
  }
  const start = addDays(sowingDay, SPRING_CUT_EARLIEST_DAYS);
  return start ? { start, end: addDaysOrLast(sowingDay, SPRING_CUT_LATEST_DAYS) } : undefined;
}
