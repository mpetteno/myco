/*
 * The app's one clock: today, for every part that shows it. A part that calls `useToday` is
 * drawn again when the day changes. The clock looks at the time at the next midnight, once a
 * minute, when the window regains focus and when the page is shown again: a timer does not run
 * while the computer sleeps, so after a sleep the midnight timer is late, and a computer can
 * wake without telling the page. It runs while a part reads it, with one pair of timers for
 * all of them. A request works out the day when it starts (`localDay()`).
 */

import { useSyncExternalStore } from 'react';

import { localDay } from '@/shared/units/days';

// Who is told to look at the day again.
const readers = new Set<() => void>();

// How long the clock waits before it looks again, beside midnight: the longest the day can be
// wrong after a sleep through midnight.
const LOOK_EVERY_MS = 60_000;

let midnightTimer: ReturnType<typeof setTimeout> | undefined;
let minuteTimer: ReturnType<typeof setTimeout> | undefined;

/** Today as a day in the device's time zone, kept current. */
export function useToday(): string {
  // The day is read from the device each time, so a part drawn after a change never starts on yesterday.
  return useSyncExternalStore(subscribe, today);
}

const today = (): string => localDay();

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

// A look tells the readers to ask for the day again; one that gets the same day is not drawn.
function lookEachMinute(): void {
  minuteTimer = setTimeout(() => {
    look();
    lookEachMinute();
  }, LOOK_EVERY_MS);
}

function subscribe(reader: () => void): () => void {
  if (readers.size === 0) {
    waitForMidnight();
    lookEachMinute();
    window.addEventListener('focus', look);
    document.addEventListener('visibilitychange', look);
  }
  readers.add(reader);
  return () => {
    readers.delete(reader);
    if (readers.size > 0) return;
    clearTimeout(midnightTimer);
    clearTimeout(minuteTimer);
    window.removeEventListener('focus', look);
    document.removeEventListener('visibilitychange', look);
  };
}
