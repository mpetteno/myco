/*
 * Opens a sheet as a modal dialog with the focus on its title, and on close gives the focus back
 * to the element that asked for it or to the one that had it before.
 */

import { useImperativeHandle, useLayoutEffect, useRef } from 'react';
import type { Ref, RefObject } from 'react';

import { useLatest } from './useLatest';

/** Where the focus of a sheet goes. */
export type SheetFocus = {
  /** When it changes, the sheet scrolls to its top and the focus moves to its title: a new page of the same sheet. */
  key?: string;
  /** The id of the element that gets the focus when the sheet closes. Without it, the element that had it before. */
  returnId?: string;
};

/** The dialog, its title and the part of it that scrolls. */
export type SheetDialog = {
  readonly dialog: RefObject<HTMLDialogElement | null>;
  readonly heading: RefObject<HTMLHeadingElement | null>;
  readonly content: RefObject<HTMLDivElement | null>;
};

export function useSheetDialog(bodyRef: Ref<HTMLDivElement> | undefined, focus: SheetFocus = {}): SheetDialog {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const returnTarget = useLatest(focus.returnId);
  const focusKey = focus.key;
  useImperativeHandle(bodyRef, () => content.current!, []);
  useLayoutEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const element = dialog.current!;
    // Read when the sheet closes, so the focus goes where the last render asked.
    const returnId = () => returnTarget.current;
    element.showModal();
    heading.current?.focus();
    return () => {
      element.close();
      const id = returnId();
      const target = id ? document.getElementById(id) : previous;
      const next = target?.isConnected && !target.closest('[hidden],[inert]') ? target : previous;
      if (next?.isConnected && !next.closest('[hidden],[inert]')) next.focus({ preventScroll: true });
    };
  }, [returnTarget]);
  useLayoutEffect(() => {
    if (focusKey === undefined) return;
    if (content.current) content.current.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
  }, [focusKey]);
  return { dialog, heading, content };
}
