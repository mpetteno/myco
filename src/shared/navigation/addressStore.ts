/*
 * The browser's address as a store: where the person is, for React to read with
 * useSyncExternalStore, and the ways to go elsewhere. Going to a place adds a history entry,
 * which Back returns from, or takes the current entry's place. Each entry carries a number in
 * its state, one more than the entry before it, so the store can tell which way a Back or
 * Forward went, and an entry the store added carries the path it was reached from, so a
 * screen can say where Back leads. An entry the store did not make (the sign-in library empties the part after
 * `#` of an email link, which adds one) gets the next number when it shows, and changes
 * nothing while the path stays the same. Before a Back or Forward leaves the entry shown the
 * store asks the leave check, if one is set: a check that holds the move gets the function
 * that makes it later, and the store returns to the entry the person was on without telling
 * anyone. The store never changes an address on its own.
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
   * The place the current entry was reached from, which Back returns to: the same object
   * until it changes. Undefined for an entry the store did not add, as the one the app was
   * opened on: Back from it may leave the app.
   */
  readonly getPrevious: () => Place | undefined;
  /**
   * Goes to `place`. `push`, the default, adds an entry that Back returns from. `replace`
   * puts the place where the current entry is and keeps what follows the path (`?…`, `#…`).
   */
  readonly navigate: (place: AppPlace, how?: 'push' | 'replace') => void;
  /** What the browser's Back button does, for a caller that has already asked: the leave check is not. */
  readonly back: () => void;
  /**
   * Sets what is asked before a Back or Forward of the browser leaves the entry shown.
   * `mayLeave` returns true to let the move happen. To hold it, it returns false and keeps
   * `go`, which makes the move when called later; it must not call `go` before it returns.
   * Returns the function that removes the check.
   */
  readonly guardLeave: (mayLeave: (go: () => void) => boolean) => () => void;
};

export function createAddressStore(): AddressStore {
  const listeners = new Set<() => void>();
  let shown: { path: string; place: Place } | undefined;
  let before: { path: string; place: Place } | undefined;
  // What `getPrevious` answered last, for the time a held move is being undone.
  let previousShown: Place | undefined;
  const tell = () => listeners.forEach((listener) => listener());
  const leave = createLeaveCheck();
  const moves = createMoves(tell, leave.allows);

  return {
    subscribe(listener) {
      if (listeners.size === 0) {
        window.addEventListener('popstate', moves.follow);
        moves.start();
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) window.removeEventListener('popstate', moves.follow);
      };
    },
    getSnapshot() {
      if (moves.returning() && shown) return shown.place;
      const path = window.location.pathname;
      if (shown?.path !== path) shown = { path, place: parseAddress(path) };
      return shown.place;
    },
    getPrevious() {
      if (moves.returning()) return previousShown;
      const path = entryOrigin(window.history.state);
      if (path !== undefined && before?.path !== path) before = { path, place: parseAddress(path) };
      previousShown = path === undefined ? undefined : before?.place;
      return previousShown;
    },
    navigate(place, how = 'push') {
      const path = addressOf(place);
      const from = window.location.pathname;
      if (path === from) return;
      const index = moves.index();
      if (how === 'push') window.history.pushState({ mycoIndex: index + 1, mycoFrom: from }, '', path);
      else window.history.replaceState(numbered(index), '', path + window.location.search + window.location.hash);
      moves.wentTo(how === 'push' ? index + 1 : index);
      tell();
    },
    back: () => moves.go(-1),
    guardLeave: (check) => leave.set(check),
  };
}

/**
 * The address of the app's start on this host, for a link that leads back to the app, as the
 * one in a sign-up email does. The sign-in service allows that address and no deeper one.
 */
export function appStart(): string {
  return new URL('/', window.location.origin).href;
}

// The Back and Forward moves of the browser. Each entry reached is numbered, if it is not yet,
// as the one after the entry before it. A move to another path that the leave check holds is
// undone instead of followed: `mayLeave` asks it. `arrived` is called for a move that is followed. `go` makes a
// move without asking the check, `index` is the number of the entry shown, `start` numbers the
// entry the store starts on, and `wentTo` records an entry the store went to by itself.
function createMoves(arrived: () => void, mayLeave: (go: () => void) => boolean) {
  // The number and the path of the entry the person was on before the last move.
  let lastIndex = 0;
  let lastPath = window.location.pathname;
  // On the way back to the entry a held move left: the address is not the place shown.
  let returning = false;
  // The next move was asked about already, or needs no asking.
  let passing = false;

  function go(steps: number) {
    passing = true;
    window.history.go(steps);
  }
  function follow() {
    if (returning) {
      returning = false;
      return;
    }
    const index = entryIndex(window.history.state) ?? lastIndex + 1;
    if (entryIndex(window.history.state) === undefined) window.history.replaceState(numbered(index), '');
    const steps = index - lastIndex;
    const asked = passing;
    passing = false;
    const leaves = steps !== 0 && window.location.pathname !== lastPath;
    if (leaves && !asked && !mayLeave(() => go(steps))) {
      returning = true;
      window.history.go(-steps);
      return;
    }
    lastIndex = index;
    lastPath = window.location.pathname;
    arrived();
  }
  return {
    follow,
    go,
    returning: () => returning,
    index: () => entryIndex(window.history.state) ?? lastIndex,
    start() {
      lastPath = window.location.pathname;
      lastIndex = entryIndex(window.history.state) ?? 0;
      if (entryIndex(window.history.state) === undefined) window.history.replaceState(numbered(lastIndex), '');
    },
    wentTo(index: number) {
      lastIndex = index;
      lastPath = window.location.pathname;
      passing = false;
    },
  };
}

// The leave check of the store: `set` puts one in place and returns the function that removes
// it, and `allows` asks it, and lets every move happen while there is none.
function createLeaveCheck() {
  let mayLeave: ((go: () => void) => boolean) | undefined;
  return {
    allows: (go: () => void) => mayLeave?.(go) ?? true,
    set(check: (go: () => void) => boolean) {
      mayLeave = check;
      return () => {
        if (mayLeave === check) mayLeave = undefined;
      };
    },
  };
}

// The number the store gave an entry, read from the entry's state.
function entryIndex(state: unknown): number | undefined {
  if (typeof state !== 'object' || state === null || !('mycoIndex' in state)) return undefined;
  return typeof state.mycoIndex === 'number' ? state.mycoIndex : undefined;
}

// The path an entry was reached from, read from the entry's state.
function entryOrigin(state: unknown): string | undefined {
  if (typeof state !== 'object' || state === null || !('mycoFrom' in state)) return undefined;
  return typeof state.mycoFrom === 'string' ? state.mycoFrom : undefined;
}

// The state of the current entry with its number, keeping what else is stored there.
function numbered(index: number): object {
  const state: unknown = window.history.state;
  return { ...(typeof state === 'object' ? state : null), mycoIndex: index };
}
