/*
 * What a day of the month grid can be given besides its work, and what the day buttons of one
 * grid share. Each screen that picks a date fills in what it needs.
 */

import type { ReactNode } from 'react';

/** A day's label and look when the grid is used to choose a date. */
export type DayDecoration = {
  readonly label: string;
  readonly tone?: 'suggested' | 'recommended' | 'regional';
  readonly possible?: boolean;
  readonly badge?: string;
};

/** A mark on one day, such as the first recorded activity. */
export type DayMarker = { readonly date: string; readonly label: string; readonly symbol: string };

/** What every day button of one grid shares. */
export type DayGrid = {
  readonly month: string;
  readonly day: string;
  readonly focusDay: string;
  readonly disabled: boolean;
  readonly compact: boolean;
  readonly minDay: string | undefined;
  readonly decorate: ((day: string) => DayDecoration) | undefined;
  readonly renderContent: ((day: string) => ReactNode) | undefined;
  readonly marker: DayMarker | undefined;
  readonly harvestCounts: ReadonlyMap<string, number> | undefined;
  readonly onFocus: (day: string) => void;
  readonly onDay: (day: string) => void;
};
