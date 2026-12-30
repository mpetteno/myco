/*
 * Subscribes a component to the theme store of theme.ts: it renders again when the theme
 * changes, here, in another tab or on the device. Code that chooses a colour itself, the canvas
 * drawings and the crop colours, asks useDarkMode; a Tailwind `dark:` class needs no hook.
 * See docs/appearance.md.
 */

import { useSyncExternalStore } from 'react';

import type { Theme, ThemeChoice } from './theme';
import { chooseTheme, getTheme, getThemeChoice, subscribeTheme, toggleTheme } from './theme';

export function useTheme(): { theme: Theme; toggleTheme: () => void } {
  const theme = useSyncExternalStore(subscribeTheme, getTheme);
  return { theme, toggleTheme };
}

/** What the person chose, which may be to follow the device. */
export function useThemeChoice(): { choice: ThemeChoice; chooseTheme: (choice: ThemeChoice) => void } {
  const choice = useSyncExternalStore(subscribeTheme, getThemeChoice);
  return { choice, chooseTheme };
}

/** Whether the dark theme is on. */
export function useDarkMode(): boolean {
  return useTheme().theme === 'dark';
}
