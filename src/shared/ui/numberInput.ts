/*
 * What number fields share. A field's `min` admits the value itself, so a field for an amount
 * that must be above zero takes a small amount as its `min` and the browser refuses 0. The
 * mouse wheel over a field that has the focus would step its value: the field lets the focus go
 * while the wheel turns, so the page scrolls, and takes it back, so the next key is still its
 * own and not the drawing's (shared/keyboard/useEditorShortcuts.ts).
 */

import type { WheelEvent } from 'react';

/** The least a field for an amount above zero accepts. */
export const SMALLEST_POSITIVE_AMOUNT = 0.000001;

/** The `onWheel` of every number field. */
export function keepValueOnWheel(event: WheelEvent<HTMLInputElement>): void {
  const field = event.currentTarget;
  if (document.activeElement !== field) return;
  field.blur();
  // The browser steps the value right after this event; what the person focused meanwhile stays focused.
  setTimeout(() => {
    if (document.activeElement === document.body) field.focus({ preventScroll: true });
  });
}
