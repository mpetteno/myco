/*
 * Whether the window matches a CSS media query, followed as the window changes. The parts that
 * ask one query share one listener, added with the first of them and removed with the last.
 * Where the browser has no media queries the answer is no.
 */

import { useSyncExternalStore } from 'react';

type Listen = (reader: () => void) => () => void;

// One way to listen for each query, so a part keeps its listener from one render to the next.
const listeners = new Map<string, Listen>();

export function useMediaQuery(query: string): boolean {
  // The window is asked each time: no answer is kept, so every part reads the same one.
  return useSyncExternalStore(listenerFor(query), () => window.matchMedia?.(query).matches ?? false);
}

function listenerFor(query: string): Listen {
  let listen = listeners.get(query);
  if (!listen) {
    listen = sharedListener(query);
    listeners.set(query, listen);
  }
  return listen;
}

function sharedListener(query: string): Listen {
  const readers = new Set<() => void>();
  const tell = () => {
    for (const reader of readers) reader();
  };
  // The browser's object for the query, kept only while a part reads it: a test replaces `matchMedia`.
  let media: MediaQueryList | undefined;
  return (reader) => {
    if (readers.size === 0) {
      media = window.matchMedia?.(query);
      media?.addEventListener('change', tell);
    }
    readers.add(reader);
    return () => {
      readers.delete(reader);
      if (readers.size > 0) return;
      media?.removeEventListener('change', tell);
      media = undefined;
    };
  };
}
