/*
 * What a month grid shares with the parts placed inside it: the month shown and how the whole
 * grid behaves. WorkMonthGrid provides it; its header and its days read it, so a screen says
 * each value once, on the grid.
 */

import { createContext, useContext } from 'react';

export type MonthGrid = {
  readonly month: string;
  /** Days before it cannot be chosen, nor months before its month. */
  readonly minDay: string | undefined;
  readonly disabled: boolean;
  /** Shorter days and a short month name, for a grid in a panel or a card. */
  readonly compact: boolean;
};

export const MonthGridContext = createContext<MonthGrid | null>(null);

export function useMonthGrid(): MonthGrid {
  const grid = useContext(MonthGridContext);
  if (!grid) throw new Error('useMonthGrid: no month grid around this part');
  return grid;
}
