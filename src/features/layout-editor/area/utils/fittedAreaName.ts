/*
 * Fits the name of what grows in an area to the room the area has on the screen. The text does
 * not grow with the drawing, so zooming in shows more of it. The crop is tried whole with its
 * cultivar under it, then alone; several crops are then the first and how many more. Each is
 * tried on one line and on two, across the screen and then upright, in the usual size and then
 * in a smaller one. What still does not fit is cut short, every word of it, so two onions side
 * by side stay apart; with no room for that, the bed's drawing writes the area's number and the
 * garden's nothing. A mark before the name says that the area is planted in turns. See docs/planting.md, "Names on the drawing".
 */

import { TURNS_MARK } from '@/domain/catalogue/areaPlantNames';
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

/** How wide a text comes out at a size, in pixels. */
export type MeasureText = (text: string, fontSizePx: number) => number;

// The sizes of a label's text, in pixels: its fonts, the height of a line, and the room beside it.
type TextSize = {
  readonly nameFontPx: number;
  readonly cultivarFontPx: number;
  readonly lineHeightPx: number;
  readonly paddingXPx: number;
};

type Reading = { readonly lines: readonly string[]; readonly cultivars?: readonly string[] };

// What a label may do: `tall` lets the cultivars take two lines, `level` keeps it from standing upright.
type LabelOptions = { readonly tall?: boolean; readonly level?: boolean };

type Setting = { readonly size: TextSize; readonly measure: MeasureText; readonly level?: boolean };

const usual: TextSize = { nameFontPx: 12, cultivarFontPx: 11, lineHeightPx: 14, paddingXPx: 4 };
const small: TextSize = { nameFontPx: 10, cultivarFontPx: 9, lineHeightPx: 12, paddingXPx: 3 };

// For a number alone: digits need less height than letters.
const digits: TextSize = { nameFontPx: 9, cultivarFontPx: 9, lineHeightPx: 8, paddingXPx: 3 };

const PADDING_Y_PX = 1;

// A word cut shorter than this says too little.
const LEAST_LETTERS = 3;

/** The label of an area's crops for the room it has, whole or else cut short, or null when nothing fits. */
export const fittedAreaName = (names: AreaPlantNames, room: LabelRoom, measure: MeasureText): FittedName | null =>
  wholeAreaName(names, room, measure) ?? cutAreaName(names, room, measure);

/**
 * The label with every crop written out, with the cultivars where they fit, or null. With
 * `tall`, for a label that covers no plants, the cultivars may take two lines.
 */
export function wholeAreaName(
  names: AreaPlantNames,
  room: LabelRoom,
  measure: MeasureText,
  { tall = false, level }: LabelOptions = {},
): FittedName | null {
  const { crops, cultivars } = names;
  if (!crops.length) return null;
  const readings = readingsOf(marked(names, crops.join(' + ')));
  return (
    firstThatFits(withCultivars(readings, cultivars, { tall }), room, { size: usual, measure, level }) ??
    firstThatFits(readings, room, { size: usual, measure, level }) ??
    firstThatFits(readings, room, { size: small, measure, level })
  );
}

/**
 * The whole labels of an area for a place with no room of its own, best first: with the
 * cultivars, without, and smaller. Each in its narrowest reading or in its lowest.
 */
export function looseAreaNames(names: AreaPlantNames, measure: MeasureText, shape: 'narrow' | 'low'): FittedName[] {
  const { crops, cultivars } = names;
  if (!crops.length) return [];
  const readings = readingsOf(marked(names, crops.join(' + ')));
  const best = (choices: readonly Reading[], size: TextSize) =>
    choices
      .map((reading) => label(reading, { size, measure }))
      .sort((a, b) =>
        shape === 'narrow'
          ? a.widthPx - b.widthPx || a.heightPx - b.heightPx
          : a.heightPx - b.heightPx || a.widthPx - b.widthPx,
      )
      .slice(0, 1);
  return [
    ...best(withCultivars(readings, cultivars, { tall: true }), usual),
    ...best(readings, usual),
    ...best(readings, small),
  ];
}

/**
 * The label that says less than the whole: the first crop and how many more, then its words cut, or
 * null. Where the mark of the turns leaves no room for the name, it is the mark that goes.
 */
export function cutAreaName(
  names: AreaPlantNames,
  room: LabelRoom,
  measure: MeasureText,
  { level }: LabelOptions = {},
): FittedName | null {
  const { crops, cultivars, inTurns } = names;
  if (!crops.length) return null;
  const first = marked(names, crops[0]);
  const more = crops.length > 1 ? ` +${crops.length - 1}` : '';
  const short = more ? readingsOf(first + more) : [];
  return (
    firstThatFits(short, room, { size: usual, measure, level }) ??
    firstThatFits(short, room, { size: small, measure, level }) ??
    longestCut(first, more, room, { size: small, measure, level }) ??
    (inTurns ? cutAreaName({ crops, cultivars }, room, measure, { level }) : null)
  );
}

/** The label of an area with no room for a name: its number, or null when not even that fits. */
export const fittedAreaNumber = (number: string, room: LabelRoom, measure: MeasureText): FittedName | null =>
  firstThatFits([{ lines: [number] }], room, { size: usual, measure }) ??
  firstThatFits([{ lines: [number] }], room, { size: digits, measure });

// A name with the mark of the turns before it, when the area has them.
const marked = ({ inTurns }: AreaPlantNames, name: string): string => (inTurns ? TURNS_MARK + name : name);

// The first reading that fits across the screen, else the first that fits upright.
function firstThatFits(readings: readonly Reading[], room: LabelRoom, setting: Setting): FittedName | null {
  const labels = readings.map((reading) => label(reading, setting)).sort((a, b) => a.lines.length - b.lines.length);
  const across = labels.find((item) => holds(room, item));
  if (across || setting.level) return across ?? null;
  const upright = labels.find((item) => holds(turned(room), item));
  return upright ? { ...upright, upright: true } : null;
}

function label({ lines, cultivars }: Reading, { size, measure }: Setting): FittedName {
  const written: NameLine[] = lines.map((text) => ({ text, fontSizePx: size.nameFontPx }));
  for (const text of cultivars ?? []) written.push({ text, fontSizePx: size.cultivarFontPx, cultivar: true });
  const widthPx = Math.max(...written.map(({ text, fontSizePx }) => measure(text, fontSizePx)));
  return {
    lines: written,
    lineHeightPx: size.lineHeightPx,
    widthPx: Math.ceil(widthPx) + 2 * size.paddingXPx,
    heightPx: written.length * size.lineHeightPx + 2 * PADDING_Y_PX,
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

// Each reading of the crops with the cultivars under it; none without cultivars.
const withCultivars = (readings: readonly Reading[], cultivars: string, { tall = false }: LabelOptions): Reading[] =>
  cultivars
    ? cultivarLines(cultivars, tall).flatMap((lines) => readings.map((reading) => ({ ...reading, cultivars: lines })))
    : [];

// The cultivars on one line and, for a tall label, on two: parted from the format, else at a space.
function cultivarLines(cultivars: string, tall: boolean): (readonly string[])[] {
  if (!tall) return [[cultivars]];
  const parts = cultivars.split(' · ');
  return [
    [cultivars],
    ...(parts.length === 2
      ? [parts]
      : readingsOf(cultivars)
          .slice(1)
          .map(({ lines }) => lines)),
  ];
}

function breaks(name: string): Reading[] {
  const words = name.split(' ');
  return words
    .slice(1)
    .map((_, index) => ({ lines: [words.slice(0, index + 1).join(' '), words.slice(index + 1).join(' ')] }));
}

// The cut that keeps the most letters: across the screen or upright, on one line or on two.
function longestCut(name: string, more: string, room: LabelRoom, setting: Setting): FittedName | null {
  const cuts = (setting.level ? [false] : [false, true]).flatMap((upright) => {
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
  const fits = (line: string) => measure(line, size.nameFontPx) <= room.widthPx - 2 * size.paddingXPx;
  if (fits(text + more)) return text + more;
  const least = LEAST_LETTERS + (text.startsWith(TURNS_MARK) ? TURNS_MARK.length : 0);
  for (let count = text.length - 1; count >= least; count -= 1) {
    const shortened = `${text.slice(0, count).trimEnd()}…${more}`;
    if (fits(shortened)) return shortened;
  }
  return '';
}
