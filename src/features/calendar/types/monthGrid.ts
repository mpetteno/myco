/*
 * What a day of the month grid can be given besides its work, and what the day buttons of one
 * grid share. Each screen that picks a date fills in what it needs.
 */

import type { ReactNode } from 'react';

const dayTones = ['possible', 'suggested', 'regional'] as const;

/** What the date advice says of a day: possible, the one suggested, or only inside the regional window. */
export type DayTone = (typeof dayTones)[number];

/** A day's label and look when the grid is used to choose a date. */
export type DayDecoration = {
  readonly label: string;
  readonly tone?: DayTone;
  readonly badge?: string;
};

/** A mark on one day, such as the first recorded activity. */
export type DayMarker = { readonly date: string; readonly label: string; readonly symbol: string };

/** One line of the legend under a grid: a sign, the look of an advised day, or a colour of its own. */
export type LegendEntry = {
  readonly label: string;
  readonly symbol?: string;
  readonly tone?: DayTone;
  readonly color?: string;
};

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
  readonly careCounts: ReadonlyMap<string, number> | undefined;
  readonly onFocus: (day: string) => void;
  readonly onDay: (day: string) => void;
};
