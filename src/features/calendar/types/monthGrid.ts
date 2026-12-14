/*
 * What the month grid is given besides the month and its work: how it moves, what a day
 * shows, and how the grid looks. Each screen that picks a date fills in what it needs.
 */

import type { ReactNode } from 'react';

/** How the grid moves: between months, to a day, to today. */
export type MonthGridNavigation = {
  readonly onMonth?: (month: string) => void;
  readonly onDay: (day: string) => void;
  readonly onToday: () => void;
  /** Makes the arrows step between recorded versions instead of months. */
  readonly records?: { readonly previous?: () => void; readonly next?: () => void };
};

/** A day's label and look when the grid is used to choose a date. */
export type DayDecoration = {
  readonly label: string;
  readonly tone?: 'suggested' | 'recommended' | 'regional';
  readonly possible?: boolean;
  readonly badge?: string;
};

/** What the days show beyond their work. */
export type MonthGridDays = {
  readonly decorate?: (day: string) => DayDecoration;
  readonly renderContent?: (day: string) => ReactNode;
  readonly marker?: { readonly date: string; readonly label: string; readonly symbol: string };
  readonly harvestCounts?: ReadonlyMap<string, number>;
  /** Days before it cannot be chosen, nor months before its month. */
  readonly minDay?: string;
};

/** How the grid looks. */
export type MonthGridDisplay = {
  readonly disabled?: boolean;
  readonly compact?: boolean;
  readonly showToday?: boolean;
  /** Replaces the status legend under the grid. */
  readonly legend?: ReactNode;
};

/** What every day button of one grid shares. */
export type DayGrid = {
  readonly month: string;
  readonly day: string;
  readonly focusDay: string;
  /** Arrow keys move between days, and only one day is in the tab order. */
  readonly keyboard: boolean;
  readonly disabled: boolean;
  readonly compact: boolean;
  readonly days: MonthGridDays;
  readonly onFocus: (day: string) => void;
  readonly onDay: (day: string) => void;
};
