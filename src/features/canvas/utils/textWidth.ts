/*
 * How wide a text comes out on a drawing, in pixels, so a label is fitted before it is drawn.
 * A width is measured once and remembered: a drawing places its names again on every frame of a
 * pan, with the same texts.
 */

export const LABEL_FONT = 'system-ui, sans-serif';

// More than the names of a garden and their cut forms: past it the widths are measured afresh.
const MOST_REMEMBERED = 5000;

let measuring: CanvasRenderingContext2D | null | undefined;

// The widths measured so far, by font size and then by text.
const remembered = new Map<number, Map<string, number>>();
let rememberedCount = 0;

/** The width of a text in the drawings' font. Without a 2D context no drawing shows, and it is 0. */
export function textWidthPx(text: string, fontSizePx: number): number {
  if (measuring === undefined) measuring = document.createElement('canvas').getContext('2d');
  if (!measuring) return 0;
  const known = remembered.get(fontSizePx)?.get(text);
  if (known !== undefined) return known;
  measuring.font = `${fontSizePx}px ${LABEL_FONT}`;
  const widthPx = measuring.measureText(text).width;
  remember(text, fontSizePx, widthPx);
  return widthPx;
}

function remember(text: string, fontSizePx: number, widthPx: number): void {
  if (rememberedCount >= MOST_REMEMBERED) {
    remembered.clear();
    rememberedCount = 0;
  }
  const ofSize = remembered.get(fontSizePx) ?? new Map<string, number>();
  remembered.set(fontSizePx, ofSize);
  ofSize.set(text, widthPx);
  rememberedCount += 1;
}
