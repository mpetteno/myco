/*
 * A value with its Undo and Redo, as plain data: the present value, up to 20 earlier ones and
 * the ones Undo stepped back over. A value that holds what the present one holds is no change
 * (`sameData`), so the value must be plain data, never undefined. Each step gives a new history,
 * or null when there is nothing to step to. See docs/planting.md, "Lay out the garden".
 */

import { sameData } from '@/shared/types/sameData';

// How many earlier values Undo can step back to.
const UNDO_STEPS = 20;

/** A value with what Undo and Redo can step to. */
export type UndoHistory<T> = {
  readonly past: readonly T[];
  readonly present: T;
  readonly future: readonly T[];
};

/** A history with nothing to undo or redo. */
export function startHistory<T>(present: T): UndoHistory<T> {
  return { past: [], present, future: [] };
}

/** The history with `next` as the present value, or null when it is the same value. */
export function recorded<T>(history: UndoHistory<T>, next: T): UndoHistory<T> | null {
  if (sameData(next, history.present)) return null;
  return { past: [...history.past, history.present].slice(-UNDO_STEPS), present: next, future: [] };
}

/** The history with every value changed the same way: a change from outside, which is no step of its own. */
export function changedThroughout<T>(history: UndoHistory<T>, change: (value: T) => T): UndoHistory<T> {
  return { past: history.past.map(change), present: change(history.present), future: history.future.map(change) };
}

/** The history one step back, or null when there is nothing to undo. */
export function undone<T>(history: UndoHistory<T>): UndoHistory<T> | null {
  const previous = history.past.at(-1);
  if (previous === undefined) return null;
  return { past: history.past.slice(0, -1), present: previous, future: [history.present, ...history.future] };
}

/** The history one step forward again, or null when there is nothing to redo. */
export function redone<T>(history: UndoHistory<T>): UndoHistory<T> | null {
  const [next, ...future] = history.future;
  if (next === undefined) return null;
  return { past: [...history.past, history.present].slice(-UNDO_STEPS), present: next, future };
}
