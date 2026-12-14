/*
 * Subscribes a component to the theme store of theme.ts: it renders again when the theme
 * changes, here, in another tab or in the system. See docs/appearance.md.
 */

import { useSyncExternalStore } from 'react';

import type { Theme } from './theme';
import { getTheme, subscribeTheme, toggleTheme } from './theme';

export function useTheme(): { theme: Theme; toggleTheme: () => void } {
  const theme = useSyncExternalStore(subscribeTheme, getTheme);
  return { theme, toggleTheme };
}
