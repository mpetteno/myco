/*
 * Tells a component, while it renders, that something it depends on is no longer what it
 * was in its last render, so it can put its own state back in step before anything is shown.
 * It stands in for an effect that only sets state, which shows one render with the old state
 * first. Pass props, state or plain values: a value built anew in every render always differs.
 */

import { useState } from 'react';

/** True in the render where one of `values` differs from the render before; never in the first. Answer it by setting the component's own state only. */
export function useChanged(values: readonly unknown[]): boolean {
  const [seen, setSeen] = useState(values);
  const changed = values.length !== seen.length || values.some((value, index) => !Object.is(value, seen[index]));
  if (changed) setSeen(values);
  return changed;
}
