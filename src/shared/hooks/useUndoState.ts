/*
 * A value with its undo and redo history (`shared/undo/undoHistory.ts`), held in memory. A
 * change counts when the JSON text of the value differs, so the value must be plain data. Undo
 * and redo only hand a value back: the caller validates and saves it like any other edit.
 * See docs/planting.md, "Lay out the garden".
 */

import { useRef, useState } from 'react';
import type { RefObject, SetStateAction } from 'react';

import { recorded, redone, startHistory, undone } from '@/shared/undo/undoHistory';
import type { UndoHistory } from '@/shared/undo/undoHistory';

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
  const history = useRef<UndoHistory<T>>(startHistory(initial));

  // Takes the history and renders its value with what it now allows. The same value and history render nothing.
  function take(next: UndoHistory<T> | null): UndoHistory<T> | null {
    if (!next) return null;
    history.current = next;
    current.current = next.present;
    const value = next.present,
      canUndo = next.past.length > 0,
      canRedo = next.future.length > 0;
    setShown((previous) =>
      Object.is(previous.value, value) && previous.canUndo === canUndo && previous.canRedo === canRedo
        ? previous
        : { value, canUndo, canRedo },
    );
    return next;
  }

  return {
    ...shown,
    current,
    setValue: (update) => take(recorded(history.current, updated(update, history.current.present))) !== null,
    undo: () => take(undone(history.current))?.present ?? null,
    redo: () => take(redone(history.current))?.present ?? null,
    reset: (next) => void take(startHistory(next)),
  };
}

// The value an update asks for, from the latest one.
function updated<T>(update: SetStateAction<T>, latest: T): T {
  return isUpdater(update) ? update(latest) : update;
}

function isUpdater<T>(update: SetStateAction<T>): update is (previous: T) => T {
  return typeof update === 'function';
}
