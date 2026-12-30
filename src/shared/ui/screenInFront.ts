/*
 * What the person sees, for an answer that comes late: a dialog that opens, or a move to another
 * screen, once they have gone elsewhere would take them away from what they are doing.
 */

import { isShown } from './focusIfShown';

/**
 * Looks at the screen now and returns a check for later: whether that screen is still in front, with
 * no dialog open that was not open then.
 */
export function watchScreen(): () => boolean {
  const title = shownTitle();
  const dialogs = new Set(openDialogs());
  return () => shownTitle() === title && openDialogs().every((dialog) => dialogs.has(dialog));
}

const openDialogs = () => [...document.querySelectorAll('dialog[open]')];

// The title of the page shown: Help, the catalogue and each page of a garden have one of their own.
const shownTitle = () => [...document.querySelectorAll('h1')].find(isShown);
