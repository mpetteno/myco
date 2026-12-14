/*
 * A ref that holds the value of the last committed render, for a callback that outlives the
 * render it was made in: a listener, a registered action, a cleanup. It is written in a layout
 * effect, never during render, so a render that React discards leaves no trace. Read it in
 * handlers and effects only: during a render it still holds the value of the render before.
 */

import { useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';

export function useLatest<T>(value: T): RefObject<T> {
  const latest = useRef(value);
  useLayoutEffect(() => {
    latest.current = value;
  });
  return latest;
}
