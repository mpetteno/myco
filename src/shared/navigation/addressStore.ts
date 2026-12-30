/*
 * The browser's address as a store: where the person is, for React to read with
 * useSyncExternalStore, and the ways to go elsewhere. Going to a place adds a history entry,
 * which Back returns from, or takes the current entry's place. Each entry carries a number in
 * its state, one more than the entry before it, so the store can tell which way a Back or
 * Forward went, and an entry the store added carries the path it was reached from, so a
 * screen can say where Back leads. An entry the store did not make (the sign-in library empties the part after
 * `#` of an email link, which adds one) gets the next number when it shows, and changes
 * nothing while the path stays the same. Before a Back or Forward leaves the entry shown the
 * store asks the leave check, if one is set, with the place the move goes to: a check that
 * holds the move gets the function that makes it later, and the store returns to the entry the
 * person was on without telling anyone; a place asked for on the way goes on that entry once
 * the person is back (so does one the check asks for as it holds the move), and a move let
 * through before then is made after it. Until a held move
 * let through arrives, the person is still on that entry: a place that takes the entry's place
 * goes there. A held move let through once the person has gone on to another page is dropped.
 * What is open over a page on a phone (a bed, a window) is a step (`backSteps.ts`): the store
 * keeps one entry for each, all with the page's address, so that Back closes the one on top.
 * The store never changes an address on its own.
 * This is the one file that touches the browser's history and location.
 * See docs/code-style.md, "State".
 */

import { addressOf, parseAddress } from './address';
import type { AppPlace, Place } from './address';
import { createBackSteps } from './backSteps';
import type { BackStep, BackSteps } from './backSteps';
import { createPageEntries } from './pageEntries';

const entryWays = ['push', 'replace'] as const;

// How a place is gone to: in a new entry, or in the place of the current one.
type EntryWay = (typeof entryWays)[number];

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
  readonly navigate: (place: AppPlace, how?: EntryWay) => void;
  /** What the browser's Back button does, for a caller that has already asked: the leave check is not. */
  readonly back: () => void;
  /**
   * Sets what is asked before a Back or Forward of the browser leaves the entry shown; `to` is
   * the place the move goes to. `mayLeave` returns true to let the move happen. To hold it, it
   * returns false and keeps `go`, which makes the move when called later; it must not call
   * `go` before it returns. Returns the function that removes the check.
   */
  readonly guardLeave: (mayLeave: (go: () => void, to: Place) => boolean) => () => void;
  /**
   * Opens a step over the page: until the function it returns is called, the browser's Back
   * calls the step's `onBack`, if it is the one on top, instead of leaving the page. The
   * history follows a moment later, so a step that closes as another opens moves nothing.
   */
  readonly addStep: (step: BackStep) => () => void;
};

// A Back or Forward the browser made to another page: the place it goes to, and the function that
// makes the move again once it was undone.
type Move = { readonly to: Place; readonly go: () => void };

// Where the store stands in the history: the number of the entry shown, the path it showed last,
// and how many steps lie between the page's own entry and it.
type Entry = { readonly index: number; readonly path: string; readonly step: number };

// A held move let through: the entry it left and the one it had reached.
type Leaving = { readonly left: Entry; readonly reached: Entry };

// What is on its way.
type Way = {
  // On the way back to the entry a held move left: the address is not the place shown. A held
  // move let through on that way waits in it, to be made once the person is back.
  returning?: { next?: () => void };
  // The next move needs no asking: the store's own, or a held one let through, leaving from the
  // entry shown. The one that passes over closed steps goes on for the browser, and is asked about.
  passing: false | 'own' | 'held' | 'over';
};

type Position = {
  /** The entry the person was on before the last move. */
  readonly last: () => Entry;
  /** Reads the entry a move of the browser reached. */
  readonly reach: () => Entry;
  /** Takes the entry reached, of the same page, and gives it the page's address. */
  readonly stay: (reached: Entry) => void;
  /** Takes the entry shown; `next` numbers one without a number. */
  readonly shows: (next?: number) => void;
  /** Takes the entry shown as one just added. */
  readonly added: () => void;
  /** Whether the page of an entry still has its own. */
  readonly has: (entry: Entry) => boolean;
  /** How far ahead the next page is, if one is known. */
  readonly nextPage: () => number | undefined;
};

// What the moves call when a move arrives; when the person is back on the entry an undone move
// left, with the move if it was let through meanwhile; after a move between the entries of one
// page, with the step the browser's Back or Forward left; and for a move that must wait for the
// one on its way.
type MoveEnds = {
  readonly arrived: () => void;
  readonly returned: (next?: () => void) => void;
  readonly stepped: (left?: number) => void;
  readonly later: (move: () => void) => void;
};

// The moves that wait for one on its way.
type Waiting = Pick<MoveEnds, 'arrived' | 'returned'> & { readonly add: (move: () => void) => void };

export function createAddressStore(): AddressStore {
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((listener) => listener());
  const leave = createLeaveCheck();
  const waiting = createWaiting(tell);
  const moves = createMoves({ ...endsOf(waiting, () => steps), later: waiting.add }, (move) => {
    steps.untouched();
    return leave.allows(move);
  });
  const steps = createBackSteps(moves);
  const places = createPlaces(() => moves.returning());
  function navigate(place: AppPlace, how: EntryWay = 'push') {
    // A held move let through leaves from the entry it was held on: a place that takes the
    // entry's place belongs there, and the move goes on.
    if (how === 'replace' && moves.leaving()) {
      if (goTo(addressOf(place), how, moves.index())) tell();
    } else if (moves.moving()) waiting.add(() => navigate(place, how));
    else if (goTo(addressOf(place), how, moves.index())) {
      if (how === 'push') moves.added();
      else moves.shows();
      tell();
      if (how === 'push') steps.entered();
    }
  }

  // Past the steps open over the page, to the page before it.
  function back() {
    if (moves.moving()) waiting.add(back);
    else moves.go(-1 - moves.step());
  }

  return {
    subscribe(listener) {
      if (listeners.size === 0) {
        window.addEventListener('popstate', moves.follow);
        moves.shows(0);
        steps.start();
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size > 0) return;
        window.removeEventListener('popstate', moves.follow);
        steps.stop();
      };
    },
    getSnapshot: () => places.shown(),
    getPrevious: () => places.previous(),
    navigate,
    back,
    guardLeave: (check) => leave.set(check),
    addStep: steps.add,
  };
}

/**
 * The address of the app's start on this host, for a link that leads back to the app, as the
 * one in a sign-up email does. The sign-in service allows that address and no deeper one.
 */
export function appStart(): string {
  return new URL('/', window.location.origin).href;
}

// What happens at the end of a move: the places asked for on the way are gone to, then the
// history follows the steps open over the page.
function endsOf(waiting: Waiting, steps: () => BackSteps): Omit<MoveEnds, 'later'> {
  return {
    arrived() {
      waiting.arrived();
      steps().entered();
    },
    returned(next) {
      waiting.returned(next);
      steps().follow();
    },
    stepped(left) {
      waiting.returned();
      if (left !== undefined) steps().moved(left);
      steps().follow();
    },
  };
}

// Puts `path` in a history entry: a new one for `push`, the current one for `replace`.
// Answers whether the address changed.
function goTo(path: string, how: EntryWay, index: number): boolean {
  const from = window.location.pathname;
  if (path === from) return false;
  if (how === 'push') window.history.pushState({ mycoIndex: index + 1, mycoFrom: from }, '', path);
  else putPath(path, numbered(index));
  return true;
}

// Gives the current entry `path`, and keeps what follows it (`?…`, `#…`).
function putPath(path: string, state: unknown = window.history.state) {
  window.history.replaceState(state, '', path + window.location.search + window.location.hash);
}

// The place of the address and the place its entry was reached from, each the same object
// until it changes. While `held` (a move is being undone) both stay as they were last answered.
function createPlaces(held: () => boolean) {
  let shown: { path: string; place: Place } | undefined;
  let before: { path: string; place: Place } | undefined;
  let previous: Place | undefined;
  return {
    shown(): Place {
      if (held() && shown) return shown.place;
      const path = window.location.pathname;
      if (shown?.path !== path) shown = { path, place: parseAddress(path) };
      return shown.place;
    },
    previous(): Place | undefined {
      if (held()) return previous;
      const path = entryOrigin(window.history.state);
      if (path !== undefined && before?.path !== path) before = { path, place: parseAddress(path) };
      previous = path === undefined ? undefined : before?.place;
      return previous;
    },
  };
}

// Places asked for while a move of the store's own, or the return from a held one, is on its
// way. `arrived` makes them once the move has arrived, and tells the listeners; `returned` makes
// them on the entry a held move left, which they belong to, before the move goes on if it was
// let through meanwhile.
function createWaiting(tell: () => void): Waiting {
  let waiting: (() => void)[] = [];
  const arrived = () => {
    const queued = waiting;
    waiting = [];
    queued.forEach((move) => move());
    tell();
  };
  return {
    add: (move) => void waiting.push(move),
    arrived,
    returned(next) {
      if (waiting.length) arrived();
      next?.();
    },
  };
}

// The Back and Forward moves of the browser. Each entry reached is numbered, if it is not yet,
// as the one after the entry before it. A move that `allows` refuses is undone instead of
// followed; `arrived` is called for a move that is followed, and `returned` once the person is
// back on the entry an undone move left, with the move if it was let through. A move between the
// entries of one page leaves nothing, so it is not asked about: the entry reached takes the
// address the page has now, and `stepped` is called. `go` makes a move without asking (a held
// one, `from` the entry it left, is dropped once the person has gone on to another page), `shows`
// records an entry the store starts on or went to by itself (`next` numbers one without a
// number), `added` one it just added, `addStep` adds one for a step over the page, `passOver`
// goes on to the page after it, asking as the browser's Forward does, and `leaving` says that a
// held move let through is on its way from the entry shown.
function createMoves({ arrived, returned, stepped, later }: MoveEnds, allows: (move: Move) => boolean) {
  const position = createPosition();
  const way: Way = { passing: false };
  const standing = createStanding(position, way);
  function go(steps: number, from?: Leaving) {
    if (way.returning) return void (way.returning.next = () => go(steps, from));
    if (way.passing) return later(() => go(steps, from));
    const last = position.last();
    if (from && !samePage(from.left, last)) return;
    way.passing = from ? 'held' : 'own';
    if (from && !position.has(from.reached)) return void window.setTimeout(() => again(from.reached.path), 0);
    window.history.go(from ? from.reached.index - last.index : steps);
  }
  // A held Forward whose entry is gone, because what asked about it got its own in that place:
  // the page gets a new entry.
  function again(path: string) {
    goTo(path, 'push', position.last().index);
    standing.added();
    arrived();
  }
  function follow() {
    const { returning: back, passing } = way;
    way.returning = undefined;
    if (back) return returned(back.next);
    const left = position.last();
    const reached = position.reach();
    const steps = reached.index - left.index;
    const asked = passing === 'own' || passing === 'held';
    way.passing = false;
    if (samePage(left, reached)) {
      position.stay(reached);
      return stepped(asked ? undefined : left.step);
    }
    const move = { to: parseAddress(reached.path), go: () => go(steps, { left, reached }) };
    // While the move is asked about, the person is on the entry it left: a place asked for waits.
    way.returning = {};
    if (steps !== 0 && !asked && reached.path !== left.path && !allows(move)) return window.history.go(-steps);
    way.returning = undefined;
    standing.shows();
    arrived();
  }
  return { ...standing, follow, go: (steps: number) => go(steps) };
}

// What the moves say of where the store stands and what is on its way, and the entries it adds.
function createStanding(position: Position, way: Way) {
  function shows(next?: number) {
    position.shows(next);
    way.passing = false;
  }
  function added() {
    position.added();
    way.passing = false;
  }
  return {
    shows,
    added,
    returning: () => !!way.returning,
    leaving: () => way.passing === 'held',
    // A move the store made itself (its own Back, a held move let through, the return from a held one) is on its way.
    moving: () => way.passing !== false || !!way.returning,
    index: () => entryNumber(window.history.state, 'mycoIndex') ?? position.last().index,
    step: () => position.last().step,
    addStep() {
      const { index, step } = position.last();
      window.history.pushState({ ...numbered(index + 1), mycoStep: step + 1 }, '');
      added();
    },
    passOver() {
      const ahead = position.nextPage();
      if (ahead === undefined) return;
      way.passing = 'over';
      window.history.go(ahead);
    },
  };
}

// Where the store stands in the history, and the pages it knows of before and after.
function createPosition(): Position {
  let last: Entry = { index: 0, path: window.location.pathname, step: 0 };
  const pages = createPageEntries();
  function shows(next = last.index) {
    last = entryShown(next);
    pages.seen(ownIndex(last));
  }
  return {
    last: () => last,
    reach() {
      const reached = entryShown(last.index + 1);
      pages.seen(ownIndex(reached));
      return reached;
    },
    stay: (reached) => void (last = withPath(reached, last.path)),
    shows,
    added() {
      pages.added(last.index + 1);
      shows();
    },
    has: (entry) => pages.has(ownIndex(entry)),
    nextPage() {
      const page = pages.after(last.index);
      return page === undefined ? undefined : page - last.index;
    },
  };
}

// The leave check of the store: `set` puts one in place and returns the function that removes
// it, and `allows` asks it, and lets every move happen while there is none.
function createLeaveCheck() {
  let mayLeave: ((go: () => void, to: Place) => boolean) | undefined;
  return {
    allows: ({ go, to }: Move) => mayLeave?.(go, to) ?? true,
    set(check: (go: () => void, to: Place) => boolean) {
      mayLeave = check;
      return () => {
        if (mayLeave === check) mayLeave = undefined;
      };
    },
  };
}

// The entry shown; one the store has not numbered yet gets the number `next`.
function entryShown(next: number): Entry {
  if (entryNumber(window.history.state, 'mycoIndex') === undefined) window.history.replaceState(numbered(next), '');
  const { state } = window.history;
  return {
    index: entryNumber(state, 'mycoIndex') ?? next,
    path: window.location.pathname,
    step: entryNumber(state, 'mycoStep') ?? 0,
  };
}

// The entry shown, given the address the page has now.
function withPath(entry: Entry, path: string): Entry {
  if (entry.path !== path) putPath(path);
  return { ...entry, path };
}

// Whether two entries are the same page's: its own, or one of a step over it.
function samePage(one: Entry, other: Entry): boolean {
  return ownIndex(one) === ownIndex(other);
}

// The number of the own entry of the page an entry belongs to.
function ownIndex({ index, step }: Entry): number {
  return index - step;
}

// A number the store wrote in an entry's state: which entry it is, or which step over its page.
function entryNumber(state: unknown, name: 'mycoIndex' | 'mycoStep'): number | undefined {
  if (typeof state !== 'object' || state === null || !(name in state)) return undefined;
  const value: unknown = Reflect.get(state, name);
  return typeof value === 'number' ? value : undefined;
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
