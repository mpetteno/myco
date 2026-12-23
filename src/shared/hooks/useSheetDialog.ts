/*
 * Opens a sheet as a modal dialog with the focus on its title, and on close gives the focus back
 * to the element that asked for it or to the one that had it before, even if that one was switched
 * off while the sheet was awaited. When what was done in the sheet
 * took that element away, the title of the card or list it was in gets the focus: the nearest place
 * marked `data-focus-place` that is still shown.
 */

import { useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';

import { focusHolder } from '@/shared/ui/focusHolder';
import { focusIfShown, nothingFocused } from '@/shared/ui/focusIfShown';

import { useLatest } from './useLatest';

/** The dialog, its title and the part of it that scrolls. */
export type SheetDialog = {
  readonly dialog: RefObject<HTMLDialogElement | null>;
  readonly heading: RefObject<HTMLHeadingElement | null>;
  readonly content: RefObject<HTMLDivElement | null>;
};

/**
 * `page` names the page shown, for a sheet with several: when it changes, the sheet scrolls to its
 * top and the focus moves to its title. `returnFocusId` is the id of the element that gets the
 * focus when the sheet closes; without it, the element that had it before.
 */
export function useSheetDialog(page: string | undefined, returnFocusId: string | undefined): SheetDialog {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const returnTarget = useLatest(returnFocusId);
  useLayoutEffect(() => {
    const previous = focusHolder();
    const places = placesAround(previous);
    const element = dialog.current;
    if (!element) return;
    // Read when the sheet closes, so the focus goes where the last render asked.
    const returnId = () => returnTarget.current;
    element.showModal();
    heading.current?.focus();
    return () => {
      element.close();
      const id = returnId();
      const target = id ? document.getElementById(id) : previous;
      const giveBack = () => {
        if (focusIfShown(target) || focusIfShown(previous)) return;
        places.some((place) => focusIfShown(place.querySelector<HTMLElement>('[tabindex="-1"]')));
      };
      giveBack();
      // A question open over the sheet goes just after it, and nothing behind it takes the focus until then.
      queueMicrotask(() => {
        if (nothingFocused()) giveBack();
      });
    };
  }, [returnTarget]);
  useLayoutEffect(() => {
    if (page === undefined) return;
    if (content.current) content.current.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
  }, [page]);
  return { dialog, heading, content };
}

// The places marked for the focus that `element` is in, the nearest first.
function placesAround(element: Element | null): Element[] {
  const place = element?.closest('[data-focus-place]');
  return place ? [place, ...placesAround(place.parentElement)] : [];
}
