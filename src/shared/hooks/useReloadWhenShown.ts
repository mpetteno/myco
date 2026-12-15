/*
 * Loads again, without a loading state, each time the screen a component is drawn in is shown
 * again (ScreenShownScope goes from false to true). A good answer replaces what is shown; a
 * failed one keeps it, as the screen's own Refresh or Retry still reports failures.
 */

import { use, useEffect, useEffectEvent, useState } from 'react';

import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';

/** How many times the screen was shown again since the component mounted. */
export function useShownAgain(): number {
  const shown = use(ScreenShownScope);
  const [seen, setSeen] = useState({ shown, count: 0 });
  if (seen.shown !== shown) setSeen({ shown, count: seen.count + (shown ? 1 : 0) });
  return seen.count;
}

/** Runs `load` each time the screen is shown again and hands a good answer to `apply`. */
export function useReloadWhenShown<T>(load: () => Promise<T>, apply: (data: T) => void): void {
  const shownAgain = useShownAgain();
  const run = useEffectEvent(load);
  const done = useEffectEvent(apply);
  useEffect(() => {
    if (shownAgain === 0) return;
    let alive = true;
    run().then(
      (data) => {
        if (alive) done(data);
      },
      // What is shown stays; the section's own Refresh reports a failure.
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [shownAgain]);
}
