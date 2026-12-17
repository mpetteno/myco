/*
 * The browser's address as a store: where the person is, for React to read with
 * useSyncExternalStore, and the ways to go elsewhere. Going to a place adds a history entry,
 * which Back returns from, or takes the current entry's place. Each entry carries a number in
 * its state, one more than the entry before it, so the store can tell which way a Back or
 * Forward went. An entry the store did not make (the sign-in library empties the part after
 * `#` of an email link, which adds one) gets the next number when it shows, and changes
 * nothing while the path stays the same. The store never changes an address on its own.
 * This is the one file that touches the browser's history and location.
 * See docs/code-style.md, "State".
 */

import { addressOf, parseAddress } from './address';
import type { AppPlace, Place } from './address';

export type AddressStore = {
  /** Calls `listener` when the address may have changed. Returns the function that stops it. */
  readonly subscribe: (listener: () => void) => () => void;
  /** The place the address names: the same object until the path changes. */
  readonly getSnapshot: () => Place;
  /**
   * Goes to `place`. `push`, the default, adds an entry that Back returns from. `replace`
   * puts the place where the current entry is and keeps what follows the path (`?…`, `#…`).
   */
  readonly navigate: (place: AppPlace, how?: 'push' | 'replace') => void;
  /** What the browser's Back button does. */
  readonly back: () => void;
};

export function createAddressStore(): AddressStore {
  const listeners = new Set<() => void>();
  let shown: { path: string; place: Place } | undefined;
  // The number of the entry the person was on before the last move.
  let lastIndex = 0;
  const tell = () => listeners.forEach((listener) => listener());

  // The entry now shown is numbered, if it is not yet, as the one after the entry before it.
  function follow() {
    const index = entryIndex(window.history.state) ?? lastIndex + 1;
    if (entryIndex(window.history.state) === undefined) window.history.replaceState(numbered(index), '');
    lastIndex = index;
    tell();
  }

  return {
    subscribe(listener) {
      if (listeners.size === 0) {
        window.addEventListener('popstate', follow);
        lastIndex = entryIndex(window.history.state) ?? 0;
        if (entryIndex(window.history.state) === undefined) window.history.replaceState(numbered(lastIndex), '');
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) window.removeEventListener('popstate', follow);
      };
    },
    getSnapshot() {
      const path = window.location.pathname;
      if (shown?.path !== path) shown = { path, place: parseAddress(path) };
      return shown.place;
    },
    navigate(place, how = 'push') {
      const path = addressOf(place);
      if (path === window.location.pathname) return;
      const index = entryIndex(window.history.state) ?? lastIndex;
      if (how === 'push') window.history.pushState({ mycoIndex: index + 1 }, '', path);
      else window.history.replaceState(numbered(index), '', path + window.location.search + window.location.hash);
      lastIndex = how === 'push' ? index + 1 : index;
      tell();
    },
    back: () => window.history.back(),
  };
}

/**
 * The address of the app's start on this host, for a link that leads back to the app, as the
 * one in a sign-up email does. The sign-in service allows that address and no deeper one.
 */
export function appStart(): string {
  return new URL('/', window.location.origin).href;
}

// The number the store gave an entry, read from the entry's state.
function entryIndex(state: unknown): number | undefined {
  if (typeof state !== 'object' || state === null || !('mycoIndex' in state)) return undefined;
  return typeof state.mycoIndex === 'number' ? state.mycoIndex : undefined;
}

// The state of the current entry with its number, keeping what others stored there.
function numbered(index: number): object {
  const state: unknown = window.history.state;
  return { ...(typeof state === 'object' ? state : null), mycoIndex: index };
}
