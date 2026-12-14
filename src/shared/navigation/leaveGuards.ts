/*
 * The forms with unsaved changes, in the order they registered. The last one answers when the
 * person leaves: its save, its discard and what the prompt says. The list is kept outside React
 * state so that a form can register without the workspace rendering again; the leave prompt
 * subscribes while it is open and follows the guard as it changes.
 */

/** What a form with unsaved changes offers the leave prompt. */
export type LeaveGuard = {
  save: () => Promise<boolean>;
  discard: () => void;
  /** True while the form is saving. */
  pending: boolean;
  /** Why the form cannot be saved now. */
  saveUnavailable?: string;
  /** Shown in the prompt in place of the general explanation. */
  help?: string;
};

export type LeaveGuards = {
  /** The guard that answers now, or null when nothing has unsaved changes. */
  active: () => LeaveGuard | null;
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
