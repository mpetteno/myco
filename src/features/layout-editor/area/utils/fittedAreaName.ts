/*
 * Fits the name of what grows in an area to the room the area has on the screen. The text does
 * not grow with the drawing, so zooming in shows more of it. The crop is tried whole with its
 * cultivar under it, then alone; several crops are then the first and how many more. Each is
 * tried on one line and on two, across the screen and then upright, in the usual size and then
 * in a smaller one. What still does not fit is cut short, every word of it, so two onions side
 * by side stay apart; an area with no room for that has its number, where the screen numbers
 * areas, or no label. See docs/planting.md, "Names on the drawing".
 */

import type { AreaPlantNames } from '@/domain/catalogue/areaPlantNames';

/** The room a label may take, in pixels across and down the screen. */
export type LabelRoom = { readonly widthPx: number; readonly heightPx: number };

/** A line of a label, as wide as `text` is at its size. */
export type NameLine = { readonly text: string; readonly fontSizePx: number; readonly cultivar?: boolean };

/** A label that fits: its lines, its box as it is read, and its turn. */
export type FittedName = LabelRoom & {
  readonly lines: readonly NameLine[];
  readonly lineHeightPx: number;
  /** Whether it reads from the bottom of the screen up. */
  readonly upright: boolean;
};

type Measure = (text: string, fontSizePx: number) => number;

type TextSize = {
  readonly name: number;
  readonly cultivar: number;
  readonly line: number;
  readonly paddingX: number;
};

type Reading = { readonly lines: readonly string[]; readonly cultivars?: string };

type Setting = { readonly size: TextSize; readonly measure: Measure };

const usual: TextSize = { name: 12, cultivar: 11, line: 14, paddingX: 4 };
const small: TextSize = { name: 10, cultivar: 9, line: 12, paddingX: 3 };

// For a number alone: digits need less height than letters.
const digits: TextSize = { name: 9, cultivar: 9, line: 8, paddingX: 3 };

const PADDING_Y_PX = 1;

// A word cut shorter than this says too little.
const LEAST_LETTERS = 3;

/** The label of an area's crops for the room it has, or null when nothing fits. */
export function fittedAreaName(
  { crops, cultivars }: AreaPlantNames,
  room: LabelRoom,
  measure: Measure,
  number?: string,
): FittedName | null {
  if (!crops.length) return null;
  const whole = crops.join(' + ');
  const more = crops.length > 1 ? ` +${crops.length - 1}` : '';
  const withCultivars = cultivars ? readingsOf(whole).map((reading) => ({ ...reading, cultivars })) : [];
  const short = more ? readingsOf(crops[0] + more) : [];
  const setting = { size: usual, measure };
  const smaller = { size: small, measure };
  return (
    firstThatFits(withCultivars, room, setting) ??
    firstThatFits(readingsOf(whole), room, setting) ??
    firstThatFits(readingsOf(whole), room, smaller) ??
    firstThatFits(short, room, setting) ??
    firstThatFits(short, room, smaller) ??
    longestCut(crops[0], more, room, smaller) ??
    (number
      ? (firstThatFits([{ lines: [number] }], room, setting) ??
        firstThatFits([{ lines: [number] }], room, { size: digits, measure }))
      : null)
  );
}

// The first reading that fits across the screen, else the first that fits upright.
function firstThatFits(readings: readonly Reading[], room: LabelRoom, setting: Setting): FittedName | null {
  const labels = readings.map((reading) => label(reading, setting)).sort((a, b) => a.lines.length - b.lines.length);
  const across = labels.find((item) => holds(room, item));
  if (across) return across;
  const upright = labels.find((item) => holds(turned(room), item));
  return upright ? { ...upright, upright: true } : null;
}

function label({ lines, cultivars }: Reading, { size, measure }: Setting): FittedName {
  const written: NameLine[] = lines.map((text) => ({ text, fontSizePx: size.name }));
  if (cultivars) written.push({ text: cultivars, fontSizePx: size.cultivar, cultivar: true });
  const widthPx = Math.max(...written.map(({ text, fontSizePx }) => measure(text, fontSizePx)));
  return {
    lines: written,
    lineHeightPx: size.line,
    widthPx: Math.ceil(widthPx) + 2 * size.paddingX,
    heightPx: written.length * size.line + 2 * PADDING_Y_PX,
    upright: false,
  };
}

const holds = (room: LabelRoom, box: LabelRoom): boolean =>
  box.widthPx <= room.widthPx && box.heightPx <= room.heightPx;

const turned = ({ widthPx, heightPx }: LabelRoom): LabelRoom => ({ widthPx: heightPx, heightPx: widthPx });

// A name on one line, and on two for each space it can break at, the most even break first.
function readingsOf(name: string): Reading[] {
  const uneven = ({ lines }: Reading) => Math.max(...lines.map((line) => line.length));
  return [{ lines: [name] }, ...breaks(name).sort((a, b) => uneven(a) - uneven(b))];
}

function breaks(name: string): Reading[] {
  const words = name.split(' ');
  return words
    .slice(1)
    .map((_, index) => ({ lines: [words.slice(0, index + 1).join(' '), words.slice(index + 1).join(' ')] }));
}

// The cut that keeps the most letters: across the screen or upright, on one line or on two.
function longestCut(name: string, more: string, room: LabelRoom, setting: Setting): FittedName | null {
  const cuts = [false, true].flatMap((upright) => {
    const space = upright ? turned(room) : room;
    return [{ lines: [name] }, ...breaks(name)]
      .map(({ lines }) => lines.map((line, index) => cut(line, index === lines.length - 1 ? more : '', space, setting)))
      .filter((lines) => !lines.includes(''))
      .map((lines) => ({ ...label({ lines }, setting), upright }))
      .filter((item) => holds(space, item));
  });
  const letters = ({ lines }: FittedName) => lines.reduce((sum, { text }) => sum + text.length, 0);
  return cuts.sort((a, b) => letters(b) - letters(a))[0] ?? null;
}

// A line, whole if it fits before `more`, else with as many letters as fit; empty when they are too few.
function cut(text: string, more: string, room: LabelRoom, { size, measure }: Setting): string {
  const fits = (line: string) => measure(line, size.name) <= room.widthPx - 2 * size.paddingX;
  if (fits(text + more)) return text + more;
  for (let count = text.length - 1; count >= LEAST_LETTERS; count -= 1) {
    const shortened = `${text.slice(0, count).trimEnd()}…${more}`;
    if (fits(shortened)) return shortened;
  }
  return '';
}
