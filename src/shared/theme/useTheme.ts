/*
 * Subscribes a component to the theme store of theme.ts: it renders again when the theme
 * changes, here, in another tab or in the system. Code that chooses a colour itself, the canvas
 * drawings and the crop colours, asks useDarkMode; a Tailwind `dark:` class needs no hook.
 * See docs/appearance.md.
 */

import { useSyncExternalStore } from 'react';

import type { Theme } from './theme';
import { getTheme, subscribeTheme, toggleTheme } from './theme';

export function useTheme(): { theme: Theme; toggleTheme: () => void } {
  const theme = useSyncExternalStore(subscribeTheme, getTheme);
  return { theme, toggleTheme };
}

/** Whether the dark theme is on. */
export function useDarkMode(): boolean {
  return useTheme().theme === 'dark';
}
