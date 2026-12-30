/*
 * Waits for the end of the press under way before something moves on the page: a field left by
 * pressing a button may then say what is wrong without pushing that button from under the pointer.
 */

import { useEffect, useRef } from 'react';

/** What a field asks for: `afterPress` runs `action` when no press is under way, `cancel` drops it. */
export type PressEnd = { readonly afterPress: (action: () => void) => void; readonly cancel: () => void };

/** Watches the presses on the page while `watching`. */
export function usePressEnd(watching: boolean): PressEnd {
  const pressed = useRef(false),
    waiting = useRef<() => void>(undefined),
    timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // A tick later the button has had its click, also on a touch screen, where all of a tap comes at once.
  function settle() {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const action = waiting.current;
      waiting.current = undefined;
      action?.();
    });
  }
  useEffect(() => {
    if (!watching) return;
    const down = () => {
      pressed.current = true;
    };
    const up = () => {
      pressed.current = false;
      settle();
    };
    window.addEventListener('pointerdown', down, { capture: true });
    window.addEventListener('pointerup', up, { capture: true });
    window.addEventListener('pointercancel', up, { capture: true });
    return () => {
      window.removeEventListener('pointerdown', down, { capture: true });
      window.removeEventListener('pointerup', up, { capture: true });
      window.removeEventListener('pointercancel', up, { capture: true });
      pressed.current = false;
    };
  }, [watching]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return {
    afterPress: (action) => {
      waiting.current = action;
      if (!pressed.current) settle();
    },
    cancel: () => {
      waiting.current = undefined;
    },
  };
}
