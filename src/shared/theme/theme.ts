/*
 * The theme in use, light or dark, for the whole page. A choice is kept in localStorage under
 * 'myco-theme' and followed across tabs; without one the theme follows the system. Publishing
 * sets data-theme and the browser's theme colour, as the early script in index.html does
 * before React loads: change the two together. See docs/appearance.md.
 */

import { canvasPalette } from './canvasPalette';

export type Theme = 'light' | 'dark';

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

export function subscribeTheme(listener: () => void): () => void {
  initializeTheme();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function toggleTheme(): void {
  initializeTheme();
  preference = theme === 'dark' ? 'light' : 'dark';
  try {
    window.localStorage.setItem(storageKey, preference);
  } catch {
    /* Keep the toggle usable without storage. */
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
