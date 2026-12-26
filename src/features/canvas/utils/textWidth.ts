/*
 * How wide a text comes out on a drawing, in pixels, so a label is fitted before it is drawn.
 */

export const LABEL_FONT = 'system-ui, sans-serif';

let measuring: CanvasRenderingContext2D | null | undefined;

/** The width of a text in the drawings' font. Without a 2D context no drawing shows, and it is 0. */
export function textWidthPx(text: string, fontSizePx: number): number {
  if (measuring === undefined) measuring = document.createElement('canvas').getContext('2d');
  if (!measuring) return 0;
  measuring.font = `${fontSizePx}px ${LABEL_FONT}`;
  return measuring.measureText(text).width;
}
