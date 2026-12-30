/*
 * The moon phase of a day, from the phase times that scripts/data/import-moon-phases.mjs writes to
 * moonPhases.json. Times are read in Europe/Rome. Waxing or waning is taken at noon there and
 * is undefined outside the years the file covers.
 * See docs/suggestions.md, "Choosing an activity date".
 */

import type { TranslationKey } from '@/shared/i18n/i18n';
import { isOneOf } from '@/shared/types/isOneOf';
import { dayOf, parseDay } from '@/shared/units/days';

import imported from './moonPhases.json';

export const primaryMoonPhases = ['new', 'firstQuarter', 'full', 'lastQuarter'] as const;

export type PrimaryMoonPhase = (typeof primaryMoonPhases)[number];

// Whether the moon grows or shrinks.
const moonDirections = ['waxing', 'waning'] as const;

export type MoonDirection = (typeof moonDirections)[number];

// The phases the moon passes through between two primary ones.
const intermediateMoonPhases = ['waxingCrescent', 'waxingGibbous', 'waningGibbous', 'waningCrescent'] as const;

type IntermediateMoonPhase = (typeof intermediateMoonPhases)[number];

/** The message that names each phase. */
export const moonPhaseLabels = {
  new: 'planning.new',
  firstQuarter: 'planning.firstQuarter',
  full: 'planning.full',
  lastQuarter: 'planning.lastQuarter',
  waxingCrescent: 'planning.waxingCrescent',
  waxingGibbous: 'planning.waxingGibbous',
  waningGibbous: 'planning.waningGibbous',
  waningCrescent: 'planning.waningCrescent',
} as const satisfies Record<PrimaryMoonPhase | IntermediateMoonPhase, TranslationKey>;

const phaseAfter: Record<PrimaryMoonPhase, IntermediateMoonPhase> = {
  new: 'waxingCrescent',
  firstQuarter: 'waxingGibbous',
  full: 'waningGibbous',
  lastQuarter: 'waningCrescent',
};

const localTime = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Rome',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const phases = imported.phases.flatMap(([instant, phase]) =>
  isOneOf(primaryMoonPhases, phase) ? [{ local: localTime.format(new Date(instant)), phase }] : [],
);

const phasesByDay = new Map(phases.map((entry) => [dayOf(entry.local), entry.phase]));

export const moonPhaseOn = (day: string): PrimaryMoonPhase | undefined => phasesByDay.get(day);

/** The primary phase that falls on the day, else the one the moon is passing through at noon. */
export function moonPhaseForDay(day: string): PrimaryMoonPhase | IntermediateMoonPhase | undefined {
  if (!parseDay(day)) return undefined;
  const preceding = primaryPhaseAtOrBeforeNoon(day);
  return preceding ? (moonPhaseOn(day) ?? phaseAfter[preceding]) : undefined;
}

export function moonDirectionAtNoon(day: string): MoonDirection | undefined {
  const phase = primaryPhaseAtOrBeforeNoon(day);
  if (!phase) return undefined;
  return phase === 'new' || phase === 'firstQuarter' ? 'waxing' : 'waning';
}

function primaryPhaseAtOrBeforeNoon(day: string): PrimaryMoonPhase | undefined {
  if (day < imported.start || day > imported.end) return undefined;
  const noon = `${day} 12:00`;
  const next = phases.findIndex((entry) => entry.local > noon);
  return phases[next - 1]?.phase;
}
