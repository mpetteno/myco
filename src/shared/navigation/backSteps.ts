/*
 * What is open over a page on a phone, one step above the other: a tab, a bed, its map, a window.
 * The browser's Back closes the one on top, as the arrow at the top of the screen does. A step
 * says how high it is, since React runs the effects of a screen's parts before the screen's own.
 * The history has one entry for each step. It follows a moment after a change, once React has
 * shown what the change leads to: a surplus of entries is gone back over, and a missing one is
 * added. After a Back that left its step open (a form that asks first), or a page that showed its
 * steps late, the entry is still ahead, and the person returns to it. What Back itself opens, as
 * that question, gets an entry only once the person touches the page: Chrome on Android skips the
 * entries a page adds untouched, and the ones before them, so the Back after it would leave the app.
 * The address store (addressStore.ts) makes the moves. See docs/architecture.md, "Addresses".
 */

export type BackStep = {
  /** How high the step is: see `backLevels`. Among equal ones the last opened is on top. */
  readonly level: number;
  /** What the arrow of this step does. It may leave the step open, as one that asks first does. */
  readonly onBack: () => void;
};

/** The moves through the history that the steps ask for. */
export type StepMoves = {
  /** Whether a move is on its way: its end calls `follow`. */
  readonly moving: () => boolean;
  /** How many steps the entry shown is from the page's own. */
  readonly step: () => number;
  readonly go: (steps: number) => void;
  /** Adds an entry for one more step. */
  readonly addStep: () => void;
  /** Goes on to the page after the entry shown, if one is known. */
  readonly passOver: () => void;
};

export type BackSteps = {
  /** Opens a step. Returns the function that closes it. */
  readonly add: (step: BackStep) => () => void;
  /** Brings the history to the steps that are open, in a moment. */
  readonly follow: () => void;
  /** The person is on an entry of another page. */
  readonly entered: () => void;
  /**
   * The browser went to another entry of the same page from step `left`: the step on top answers a
   * Back, and a Forward onto the entry of a closed step goes on to the page after it.
   */
  readonly moved: (left: number) => void;
  /** The browser's Back or Forward was the last thing the person did. */
  readonly untouched: () => void;
  /** Follows the steps from now on, starting with the entries an earlier load of the page left. */
  readonly start: () => void;
  readonly stop: () => void;
};

/** How high each kind of step is, from what lies under every other to the windows over them all. */
export const backLevels = {
  /** A page hidden by the screen opened from it. */
  covered: 0,
  tab: 1,
  detail: 2,
  notes: 3,
  noteForm: 4,
  screen: 5,
  /** A screen opened from another under the same header, as a bed from the map. */
  nested: 6,
  planner: 7,
  window: 8,
} as const;

export function createBackSteps(moves: StepMoves): BackSteps {
  let open: readonly BackStep[] = [];
  // The furthest step of the page that still has an entry, the one shown or one ahead of it.
  let furthest = 0;
  const settling = createLater(settle);
  const follow = settling.soon;
  const touch = createTouch(follow);
  function settle() {
    if (moves.moving()) return;
    const step = moves.step();
    const reachable = Math.min(open.length, furthest);
    if (touch.last() && open.length > step) {
      for (let added = step; added < open.length; added++) moves.addStep();
      furthest = open.length;
    } else if (reachable !== step) moves.go(reachable - step);
  }
  function entered() {
    furthest = moves.step();
    follow();
  }
  function change(steps: readonly BackStep[]) {
    open = steps;
    follow();
  }
  return {
    add(step) {
      change([...open, step]);
      return () => change(open.filter((item) => item !== step));
    },
    follow,
    entered,
    moved(left) {
      const step = moves.step();
      if (step > left && step > open.length) moves.passOver();
      if (step >= left) return;
      furthest = Math.max(furthest, left);
      touch.forget();
      onTop(open)?.onBack();
    },
    untouched: touch.forget,
    start() {
      settling.start();
      touch.watch();
      entered();
    },
    stop() {
      settling.stop();
      touch.unwatch();
    },
  };
}

// Runs `run` a moment after the last call of `soon`, between `start` and `stop`.
function createLater(run: () => void) {
  let on = false;
  let timer: number | undefined;
  return {
    soon: () => {
      window.clearTimeout(timer);
      if (on) timer = window.setTimeout(run, 0);
    },
    start: () => void (on = true),
    stop: () => {
      on = false;
      window.clearTimeout(timer);
    },
  };
}

// Whether the person touched the page after the browser's last Back or Forward (`last`), which
// `forget` says was made. `onTouch` is called at the first touch after one.
function createTouch(onTouch: () => void) {
  const events = ['click', 'keydown'] as const;
  let last = true;
  function touched() {
    if (last) return;
    last = true;
    onTouch();
  }
  return {
    last: () => last,
    forget: () => void (last = false),
    watch: () => events.forEach((name) => window.addEventListener(name, touched, { capture: true })),
    unwatch: () => events.forEach((name) => window.removeEventListener(name, touched, { capture: true })),
  };
}

// The highest step, the last opened among equal ones.
function onTop(open: readonly BackStep[]): BackStep | undefined {
  return open.reduce<BackStep | undefined>((best, step) => (best && best.level > step.level ? best : step), undefined);
}
