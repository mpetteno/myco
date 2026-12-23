/*
 * A finger held on a button, which shows its name as a mouse's hover does: a touch hovers over
 * nothing. The press that ends the hold is then no press of the button.
 */

import { useEffect, useRef, useState } from 'react';
import type { DOMAttributes } from 'react';

// How long a finger rests on the button before it counts as held, as phones count it.
const HOLD_MS = 500;

/** Whether a finger is held on the button, and what the button's frame listens to for it. */
export type TouchHold = {
  readonly held: boolean;
  readonly handlers: Required<
    Pick<
      DOMAttributes<HTMLElement>,
      'onPointerDown' | 'onPointerUp' | 'onPointerCancel' | 'onContextMenu' | 'onClickCapture'
    >
  >;
};

/** Watches for a finger held on the button inside the frame that takes `handlers`. */
export function useTouchHold(): TouchHold {
  const [held, setHeld] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The hold that the coming click ends, and whether the press under way is a finger's.
  const pressIsHold = useRef(false),
    touching = useRef(false);
  useEffect(() => () => clearTimeout(timer.current), []);

  function end() {
    clearTimeout(timer.current);
    touching.current = false;
    setHeld(false);
    // Not every phone sends a click after a hold: a later press, from the keyboard too, is one again.
    timer.current = setTimeout(() => {
      pressIsHold.current = false;
    }, HOLD_MS);
  }
  return {
    held,
    handlers: {
      onPointerDown: (event) => {
        clearTimeout(timer.current);
        pressIsHold.current = false;
        if (event.pointerType !== 'touch') return;
        touching.current = true;
        timer.current = setTimeout(() => {
          pressIsHold.current = true;
          setHeld(true);
        }, HOLD_MS);
      },
      onPointerUp: end,
      onPointerCancel: end,
      // A phone's own menu for a long press would take the finger away from the button.
      onContextMenu: (event) => {
        if (touching.current) event.preventDefault();
      },
      onClickCapture: (event) => {
        if (!pressIsHold.current) return;
        pressIsHold.current = false;
        event.preventDefault();
        event.stopPropagation();
      },
    },
  };
}
