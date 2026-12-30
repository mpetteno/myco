/*
 * The theme in use, light or dark, for the whole page. A choice of one is kept in localStorage
 * under 'myco-theme' and followed across tabs; without one the theme follows the device, and
 * choosing the device takes the stored one away. Publishing sets data-theme and the browser's theme colour, as the early script in index.html does
 * before React loads: change the two together. See docs/appearance.md.
 */

import { canvasPalette } from './canvasPalette';

const themes = ['light', 'dark'] as const;
export type Theme = (typeof themes)[number];

/** What a person may choose: one of the two, or the device's own. */
export const themeChoices = ['light', 'dark', 'device'] as const;

export type ThemeChoice = (typeof themeChoices)[number];

const storageKey = 'myco-theme';

const listeners = new Set<() => void>();

let preference: Theme | null = null;

let theme: Theme = 'light';

let media: MediaQueryList | undefined;

let initialized = false;

export function initializeTheme(): void {
  if (initialized) return;
  initialized = true;
  preference = savedTheme();
  media = window.matchMedia?.('(prefers-color-scheme: dark)');
  media?.addEventListener('change', () => {
    if (!preference) publish();
  });
  window.addEventListener('storage', (event) => {
    if (event.key === storageKey || event.key === null) {
      preference = savedTheme();
      publish();
    }
  });
  publish();
}

export function getTheme(): Theme {
  initializeTheme();
  return theme;
}

/** The theme chosen, or the device when none is. */
export function getThemeChoice(): ThemeChoice {
  initializeTheme();
  return preference ?? 'device';
}

export function subscribeTheme(listener: () => void): () => void {
  initializeTheme();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function toggleTheme(): void {
  initializeTheme();
  chooseTheme(theme === 'dark' ? 'light' : 'dark');
}

export function chooseTheme(choice: ThemeChoice): void {
  initializeTheme();
  preference = choice === 'device' ? null : choice;
  try {
    if (preference) window.localStorage.setItem(storageKey, preference);
    else window.localStorage.removeItem(storageKey);
  } catch {
    /* Keep the choice usable without storage. */
  }
  publish();
}

function savedTheme(): Theme | null {
  try {
    const value = window.localStorage.getItem(storageKey);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function publish() {
  theme = preference ?? (media?.matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', canvasPalette(theme === 'dark').panel);
  listeners.forEach((listener) => listener());
}
