/*
 * The widths of a bed's label on the garden drawing, in pixels: its name, the badge with its
 * size when it is the chosen bed, and the gap between them.
 */

import { textWidthPx } from '@/features/canvas/utils/textWidth';

export const BED_NAME_FONT_PX = 13;
export const BED_SIZE_FONT_PX = 11;

const LEAST_NAME_PX = 48;

export type BedLabelWidths = {
  readonly namePx: number;
  readonly gapPx: number;
  readonly sizePx: number;
  readonly widthPx: number;
  /** The least the label keeps in a bed too small for it: the size whole and the start of the name. */
  readonly leastWidthPx: number;
};

export function bedLabelWidths(name: string, size: string): BedLabelWidths {
  // The outline adds a pixel on each side of the name.
  const namePx = Math.ceil(textWidthPx(name, BED_NAME_FONT_PX)) + 4;
  const sizePx = size ? Math.ceil(textWidthPx(size, BED_SIZE_FONT_PX)) + 12 : 0;
  const gapPx = size ? 6 : 0;
  return {
    namePx,
    gapPx,
    sizePx,
    widthPx: namePx + gapPx + sizePx,
    leastWidthPx: Math.min(namePx, LEAST_NAME_PX) + gapPx + sizePx,
  };
}
