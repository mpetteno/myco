import { parseDay } from '@/features/history/gardenHistory';

import imported from './moonPhases.json';

export type PrimaryMoonPhase = 'new' | 'firstQuarter' | 'full' | 'lastQuarter';
export type MoonDirection = 'waxing' | 'waning';
type IntermediateMoonPhase = 'waxingCrescent' | 'waxingGibbous' | 'waningGibbous' | 'waningCrescent';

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
const phases = imported.phases.map(([instant, phase]) => ({
  local: localTime.format(new Date(instant)),
  phase: phase as PrimaryMoonPhase,
}));
const phasesByDay = new Map(phases.map((entry) => [entry.local.slice(0, 10), entry.phase]));

export const moonPhaseOn = (day: string) => phasesByDay.get(day);

function primaryPhaseAtOrBeforeNoon(day: string): PrimaryMoonPhase | undefined {
  if (day < imported.start || day > imported.end) return undefined;
  const noon = `${day} 12:00`;
  const next = phases.findIndex((entry) => entry.local > noon);
  return phases[next - 1]?.phase;
}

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
