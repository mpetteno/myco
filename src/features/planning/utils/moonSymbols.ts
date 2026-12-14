/*
 * The symbol each main moon phase gets on a planning calendar and in its legend.
 */

import type { PrimaryMoonPhase } from '@/domain/advice/moonCalendar';

export const phaseSymbols: Record<PrimaryMoonPhase, string> = {
  new: '○',
  firstQuarter: '◑',
  full: '●',
  lastQuarter: '◐',
};
