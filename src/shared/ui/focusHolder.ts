/*
 * The element that has the focus, or had it last. A browser takes the focus from a button that is
 * switched off while its action runs, and tells nobody; what opens or closes after the wait still
 * has to give it back there.
 */

import { nothingFocused } from './focusIfShown';

let last: HTMLElement | null = null;

/** Follows the focus over the page until the function it returns is called. */
export function watchFocus(): () => void {
  document.addEventListener('focusin', remember);
  return () => {
    document.removeEventListener('focusin', remember);
    last = null;
  };
}

/** The element with the focus; when nothing has it, the last one that did. */
export const focusHolder = (): HTMLElement | null => (nothingFocused() ? last : focusedElement());

function remember() {
  last = focusedElement();
}

const focusedElement = () => (document.activeElement instanceof HTMLElement ? document.activeElement : null);
