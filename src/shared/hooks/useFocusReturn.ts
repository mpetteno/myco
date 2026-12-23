/*
 * The focus after a panel goes away with the focus inside it, as when the save of its own form
 * closes it: the control that opened the panel gets it back, or the screen's drawing when that
 * control is not there to take it. A button that is disabled while it saves loses the focus before the
 * panel goes, so the last element that had it counts too, as long as nothing has taken it since. When
 * the panel goes under an open dialog, as the leave prompt that saved it, the focus is given back once
 * that dialog has gone too, if it left the focus nowhere.
 */

import { useLayoutEffect } from 'react';
import type { RefObject } from 'react';

import { focusIfShown, isShown } from '@/shared/ui/focusIfShown';

import { useLatest } from './useLatest';

/** `returnFocusId` is the id of the control that gets the focus when `panel` goes with the focus in it. */
export function useFocusReturn(panel: RefObject<HTMLElement | null>, returnFocusId: string): void {
  const target = useLatest(returnFocusId);
  useLayoutEffect(() => {
    const element = panel.current;
    // Read when the panel goes, so the focus goes where the last render asked.
    const returnId = () => target.current;
    let last = document.activeElement;
    const remember = () => {
      last = document.activeElement;
    };
    document.addEventListener('focusin', remember);
    return () => {
      document.removeEventListener('focusin', remember);
      const held = nothingFocused() ? last : document.activeElement;
      const id = returnId();
      const over = held?.closest('dialog');
      // The panel is still on the page here: what takes its place may take the focus first.
      if (element?.contains(held)) queueMicrotask(() => giveFocusTo(id));
      else if (over && !over.contains(element)) onceGone(over, () => giveFocusTo(id));
    };
  }, [panel, target]);
}

const nothingFocused = () => !document.activeElement || document.activeElement === document.body;

// Unless something has the focus already.
function giveFocusTo(id: string) {
  if (!nothingFocused()) return;
  focusIfShown(document.getElementById(id));
  // A control that waits for a save takes no focus.
  if (nothingFocused()) focusIfShown(shownDrawing());
}

// Runs `then` when `element` has left the page.
function onceGone(element: Element, then: () => void) {
  const observer = new MutationObserver(() => {
    if (element.isConnected) return;
    observer.disconnect();
    then();
  });
  observer.observe(document.body, { childList: true, subtree: true });
}

// The drawing of the screen in front.
const shownDrawing = () => [...document.querySelectorAll<HTMLElement>('[data-editor-drawing]')].find(isShown);
