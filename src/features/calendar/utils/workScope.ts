/*
 * The gardens the work calendar covers: the current one, the ones chosen, or all of them.
 */

import type { TranslationKey } from '@/shared/i18n/i18n';

/** The scopes of the work calendar, in the order its field offers them. */
export const calendarScopes = ['current', 'selected', 'all'] as const;

/** Which gardens the work calendar covers. */
export type CalendarScope = (typeof calendarScopes)[number];

/** How the calendar's field names each scope. */
export const calendarScopeLabels = {
  current: 'calendar.currentGarden',
  selected: 'calendar.selectedGardens',
  all: 'calendar.allGardens',
} as const satisfies Record<CalendarScope, TranslationKey>;

/** The ids of the gardens a scope covers. */
export function scopeGardenIds(
  scope: CalendarScope,
  {
    all,
    selected,
    current,
  }: { readonly all: readonly string[]; readonly selected: readonly string[]; readonly current: string },
): readonly string[] {
  if (scope === 'all') return all;
  return scope === 'selected' ? selected : [current];
}
