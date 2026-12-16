/*
 * The forms with unsaved changes, in the order they registered. When the person leaves, each is
 * asked in turn, the last one first: its save, its discard and what the prompt says. The list is
 * kept outside React state so that a form can register without the workspace rendering again; the
 * leave prompt subscribes while it is open and follows the guards as they change.
 */

/** What a form with unsaved changes offers the leave prompt. */
export type LeaveGuard = {
  /** The same for a form however often it registers again, so an answered form is not asked twice. */
  key: string;
  save: () => Promise<boolean>;
  discard: () => void;
  /** True while the form is saving. */
  pending: boolean;
  /** The form on the page, when it is drawn: a sheet asks only about the forms inside it. */
  element: () => HTMLFormElement | null;
  /** Why the form cannot be saved now. */
  saveUnavailable?: string;
  /** Shown in the prompt in place of the general explanation. */
  help?: string;
};

export type LeaveGuards = {
  /** The guard that answers now, or null when nothing has unsaved changes. */
  active: () => LeaveGuard | null;
  /** Every guard, in the order they registered; the same array until the list changes. */
  list: () => readonly LeaveGuard[];
  /** Adds a guard and returns the function that removes it. */
  register: (guard: LeaveGuard) => () => void;
  /** Calls `listener` whenever the active guard may have changed. Returns the function that stops it. */
  subscribe: (listener: () => void) => () => void;
};

export function createLeaveGuards(): LeaveGuards {
  let guards: readonly LeaveGuard[] = [];
  const listeners = new Set<() => void>();
  function replace(next: readonly LeaveGuard[]) {
    guards = next;
    listeners.forEach((listener) => listener());
  }
  return {
    active: () => guards.at(-1) ?? null,
    list: () => guards,
    register(guard) {
      replace([...guards, guard]);
      return () => replace(guards.filter((item) => item !== guard));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/**
 * The guards a leave asks: all of them, or only those whose form is inside `within` when a sheet
 * is closed. A form on the page under the sheet is not being left.
 */
export function askedGuards(guards: readonly LeaveGuard[], within?: Element | null): readonly LeaveGuard[] {
  return within ? guards.filter((guard) => within.contains(guard.element())) : guards;
}

/** The guard to ask next while leaving: the last registered one whose form was not answered yet. */
export function nextGuard(guards: readonly LeaveGuard[], answered: ReadonlySet<string>): LeaveGuard | null {
  for (let index = guards.length - 1; index >= 0; index--) if (!answered.has(guards[index].key)) return guards[index];
  return null;
}
