/*
 * What a month grid shares with the parts placed inside it: the month shown and how the whole
 * grid behaves. MonthGrid provides it; its header and its days read it, so a screen says
 * each value once, on the grid.
 */

import { createContext, useContext } from 'react';

export type MonthGridDisplay = {
  readonly month: string;
  /** Days before it cannot be chosen, nor months before its month. */
  readonly minDay: string | undefined;
  readonly disabled: boolean;
  /** Shorter days and a short month name, for a grid in a panel or a card. */
  readonly compact: boolean;
  /** The month's name is an h3, under the section's h2; an h2 otherwise. */
  readonly inSection: boolean;
};

export const MonthGridContext = createContext<MonthGridDisplay | null>(null);

export function useMonthGrid(): MonthGridDisplay {
  const grid = useContext(MonthGridContext);
  if (!grid) throw new Error('useMonthGrid: no month grid around this part');
  return grid;
}
