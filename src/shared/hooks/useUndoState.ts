/*
 * A value with its undo and redo history: up to 20 earlier values, held in memory. A change
 * counts when the JSON text of the value differs, so the value must be plain data. Undo and redo
 * only hand a value back: the caller validates and saves it like any other edit.
 * See docs/planting.md, "Lay out the garden".
 */

import { useRef, useState } from 'react';
import type { RefObject, SetStateAction } from 'react';

/** A value with its recent history of edits. */
export type UndoState<T> = {
  value: T;
  /** The latest value, readable before the next render. */
  current: RefObject<T>;
  /** Returns false when the update changes nothing. */
  setValue: (update: SetStateAction<T>) => boolean;
  /** Steps back and returns the value restored, or null when there is nothing to undo. */
  undo: () => NonNullable<T> | null;
  redo: () => NonNullable<T> | null;
  /** Replaces the value and forgets the history. */
  reset: (next: T) => void;
  canUndo: boolean;
  canRedo: boolean;
};

/**
 * Keep recent local edits only. Restoring a snapshot goes through the caller's
 * normal validation/save path; it never changes the server version.
 */
export function useUndoState<T>(initial: T): UndoState<T> {
  const [shown, setShown] = useState({ value: initial, canUndo: false, canRedo: false });
  const current = useRef(initial);
  const past = useRef<T[]>([]),
    future = useRef<T[]>([]);

  // Renders the value with what the history now allows. The same value and history render nothing.
  function render(value: T) {
    const canUndo = past.current.length > 0,
      canRedo = future.current.length > 0;
    setShown((previous) =>
      Object.is(previous.value, value) && previous.canUndo === canUndo && previous.canRedo === canRedo
        ? previous
        : { value, canUndo, canRedo },
    );
  }

  function setValue(update: SetStateAction<T>) {
    const next = typeof update === 'function' ? (update as (previous: T) => T)(current.current) : update;
    if (JSON.stringify(next) === JSON.stringify(current.current)) return false;
    future.current = [];
    past.current = [...past.current.slice(-19), current.current];
    current.current = next;
    render(next);
    return true;
  }
  function undo() {
    if (!past.current.length) return null;
    const next = past.current.pop()!;
    future.current.push(current.current);
    current.current = next;
    render(next);
    return next;
  }
  function redo() {
    if (!future.current.length) return null;
    const next = future.current.pop()!;
    past.current = [...past.current.slice(-19), current.current];
    current.current = next;
    render(next);
    return next;
  }
  function reset(next: T) {
    past.current = [];
    future.current = [];
    current.current = next;
    render(next);
  }
  return { ...shown, current, setValue, undo, redo, reset };
}
