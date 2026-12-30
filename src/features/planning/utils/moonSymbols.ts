/*
 * The symbol each main moon phase gets on a planning calendar and in its legend: a picture of
 * the moon, as the plain circles stand for drafts and scheduled work.
 */

import type { PrimaryMoonPhase } from '@/domain/advice/moonCalendar';

export const phaseSymbols: Record<PrimaryMoonPhase, string> = {
  new: '🌑',
  firstQuarter: '🌓',
  full: '🌕',
  lastQuarter: '🌗',
};
