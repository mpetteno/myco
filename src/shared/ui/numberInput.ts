/*
 * What number fields share. A field's `min` admits the value itself, so a field for an amount
 * that must be above zero takes a small amount as its `min` and the browser refuses 0. The
 * mouse wheel over a field that has the focus would step its value: the field gives the focus
 * up instead, and the page scrolls.
 */

import type { WheelEvent } from 'react';

/** The least a field for an amount above zero accepts. */
export const SMALLEST_POSITIVE_AMOUNT = 0.000001;

/** The `onWheel` of every number field. */
export const leaveOnWheel = (event: WheelEvent<HTMLInputElement>): void => event.currentTarget.blur();
