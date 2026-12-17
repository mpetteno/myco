/*
 * The app's one clock: today, for every part that shows it. A part that calls `useToday` is
 * drawn again when the day changes. The clock looks at the time at the next midnight, when the
 * window regains focus and when the page is shown again: a timer does not run while the
 * computer sleeps, so the day can have changed without one. It runs while a part reads it,
 * with one timer for all of them. A request works out the day when it starts (`dayKey()`).
 */

import { useSyncExternalStore } from 'react';

import { dayKey } from '@/shared/units/days';

// Who is told to look at the day again.
const readers = new Set<() => void>();

let midnightTimer: ReturnType<typeof setTimeout> | undefined;

/** Today as a day in the device's time zone, kept current. */
export function useToday(): string {
  // The day is read from the device each time, so a part drawn after a change never starts on yesterday.
  return useSyncExternalStore(subscribe, today);
}

const today = (): string => dayKey();

function look(): void {
  for (const reader of readers) reader();
}

// The time and the timer are read when this runs, not when the file loads: a test replaces both.
function waitForMidnight(): void {
  const midnight = new Date();
  midnight.setHours(24, 0, 0, 0);
  midnightTimer = setTimeout(
    () => {
      look();
      waitForMidnight();
    },
    Math.max(1, midnight.getTime() - Date.now()),
  );
}

function subscribe(reader: () => void): () => void {
  if (readers.size === 0) {
    waitForMidnight();
    window.addEventListener('focus', look);
    document.addEventListener('visibilitychange', look);
  }
  readers.add(reader);
  return () => {
    readers.delete(reader);
    if (readers.size > 0) return;
    clearTimeout(midnightTimer);
    window.removeEventListener('focus', look);
    document.removeEventListener('visibilitychange', look);
  };
}
