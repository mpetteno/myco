/*
 * The focus in a panel whose controls are off while an answer is awaited. A browser takes the focus
 * from a control that is switched off; once the answer is there the control gets it back, or the
 * title of the panel when the control is gone or stays off.
 */

import { useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';

import { focusHolder } from '@/shared/ui/focusHolder';
import { focusIfShown, nothingFocused } from '@/shared/ui/focusIfShown';

/** `waiting` while the controls of `panel` are off. Its title is its first element with `tabIndex={-1}`. */
export function useFocusKept(panel: RefObject<HTMLElement | null>, waiting: boolean): void {
  const held = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const holder = waiting ? focusHolder() : held.current;
    held.current = waiting && panel.current?.contains(holder) ? holder : null;
    if (waiting || !holder || !nothingFocused()) return;
    if (!focusIfShown(holder)) focusIfShown(panel.current?.querySelector<HTMLElement>('[tabindex="-1"]'));
  }, [panel, waiting]);
}
