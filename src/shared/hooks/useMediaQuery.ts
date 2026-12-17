/*
 * Whether the window matches a CSS media query, followed as the window changes. Where the
 * browser has no media queries the answer is no.
 */

import { useSyncExternalStore } from 'react';

// One way to listen for each query, so a part keeps its listener from one render to the next.
const listeners = new Map<string, (reader: () => void) => () => void>();

export function useMediaQuery(query: string): boolean {
  // The window is asked each time: nothing of it is kept, so a test can replace `matchMedia`.
  return useSyncExternalStore(listenerFor(query), () => window.matchMedia?.(query).matches ?? false);
}

function listenerFor(query: string): (reader: () => void) => () => void {
  let listen = listeners.get(query);
  if (!listen) {
    listen = (reader) => {
      const media = window.matchMedia?.(query);
      if (!media) return () => {};
      media.addEventListener('change', reader);
      return () => media.removeEventListener('change', reader);
    };
    listeners.set(query, listen);
  }
  return listen;
}
