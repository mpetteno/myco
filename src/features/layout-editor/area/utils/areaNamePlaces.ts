/*
 * Where the names of a bed's areas go on the bed's own drawing: just outside the bed, beside the
 * edge each area touches, so the plants stay in sight, and always level with the screen. A name
 * that fits the stretch of the edge its area has stands against the bed. A wider one stands as
 * near as the other names leave room for, with a line to its area. A name goes inside its area
 * when that touches no edge and when there is no room outside, as with the edge out of sight.
 * See docs/planting.md, "Names on the drawing".
 */

import type { AreaPlantNames } from '@/domain/catalogue/areaPlantNames';
import type { ClearanceSide } from '@/domain/layout/plantClearances';
import type { CanvasPoint } from '@/features/canvas/utils/canvasCamera';
import { boxesOverlap, sharedBox } from '@/features/canvas/utils/screenBox';
import type { ScreenBox } from '@/features/canvas/utils/screenBox';

import { cutAreaName, fittedAreaNumber, looseAreaNames, wholeAreaName } from './fittedAreaName';
import type { FittedName, MeasureText } from './fittedAreaName';

/** An area to name, where it stands on the screen, and its number in the bed's lists. */
export type NamedArea = {
  readonly id: string;
  readonly box: ScreenBox;
  readonly names: AreaPlantNames;
  readonly number: string;
};

/** The bed and the part of the plan in sight, both on the screen. */
export type NameSurroundings = { readonly bed: ScreenBox; readonly seen: ScreenBox };

/** A name that fits, the box it fills on the screen, and whether that is outside the bed. */
export type AreaNamePlace = {
  readonly name: FittedName;
  readonly box: ScreenBox;
  readonly outside: boolean;
  /** The line from a name wider than its area to the middle of the area's edge. */
  readonly line?: readonly [CanvasPoint, CanvasPoint];
};

// An area still to name: the part of it in sight, and the edges it touches, best first.
type Waiting = NamedArea & { readonly shown: ScreenBox; readonly sides: readonly ClearanceSide[] };

// A stretch along an edge of the bed, or away from it, in pixels of the screen.
type Stretch = { readonly startPx: number; readonly endPx: number };

type Drawing = NameSurroundings & {
  readonly measure: MeasureText;
  /** What the names placed so far and their lines cover. */
  readonly taken: ScreenBox[];
};

// Clear of the resize handles, whose radius is 5 px.
const GAP_PX = 6;

// Kept from the ends of the area's stretch, its border and the edge of the drawing.
const MARGIN_PX = 2;

// Between a name and the one farther from the bed.
const TIER_GAP_PX = 4;

// Kept free on both sides of the line of a name.
const LINE_ROOM_PX = 3;

// Half the height of a name on one line: kept for the next area where names stand one under another.
const HALF_NAME_PX = 9;

// Two sides this close on the screen are the same edge.
const SAME_EDGE_PX = 0.01;

/** The room the drawing of a whole bed leaves around it: a name with its cultivar. */
export const NAMES_PADDING_PX = 40;

/** The place of each area's name by the area's id; none for an area out of sight, unnamed or with no room. */
export function areaNamePlaces(
  areas: readonly NamedArea[],
  surroundings: NameSurroundings,
  measure: MeasureText,
): Map<string, AreaNamePlace> {
  const drawing: Drawing = { ...surroundings, measure, taken: [] };
  const places = new Map<string, AreaNamePlace>();
  const waiting = areas.flatMap((area): Waiting[] => {
    const shown = area.names.crops.length ? sharedBox(area.box, drawing.seen) : null;
    return shown ? [{ ...area, shown, sides: touchedClearanceSides(area.box, drawing.bed) }] : [];
  });
  // The names against the bed first, then the wider ones in order along it, then what is left.
  for (const place of [againstBed, withLine, lastResort])
    for (const area of inOrder(waiting.filter(({ id }) => !places.has(id)))) {
      const others = waiting.filter(({ id }) => id !== area.id && !places.has(id));
      const found = place(area, drawing, others);
      if (!found) continue;
      places.set(area.id, found);
      if (found.outside) drawing.taken.push(found.box);
      if (found.line) drawing.taken.push(lineBox(found.line));
    }
  return places;
}

const inOrder = (areas: readonly Waiting[]): Waiting[] =>
  [...areas].sort((a, b) => a.shown.leftPx - b.shown.leftPx || a.shown.topPx - b.shown.topPx);

// The whole name, with its cultivar, in the stretch of the edge that is the area's.
function againstBed(area: Waiting, drawing: Drawing): AreaNamePlace | null {
  for (const side of area.sides) {
    const room = ownRoom(area, side, drawing);
    const name = wholeAreaName(area.names, room, drawing.measure, { tall: true, level: true });
    const complete = name && (!area.names.cultivars || name.lines.some((line) => line.cultivar));
    if (complete) return { name, box: boxAgainst(name, room, side), outside: true };
  }
  return null;
}

// A name wider than its area's stretch, in the nearest place free of the other names.
function withLine(area: Waiting, drawing: Drawing, others: readonly Waiting[]): AreaNamePlace | null {
  for (const side of area.sides) {
    const next = others.filter((other) => other.sides[0] === side).map((other) => middle(other.shown, side));
    for (const name of looseAreaNames(area.names, drawing.measure, runsAcross(side) ? 'narrow' : 'low')) {
      const place = nearestPlace(name, { area, side, next }, drawing);
      if (place) return place;
    }
  }
  return null;
}

// Whole inside the area, else cut short beside it or inside, else the area's number.
function lastResort({ shown, box, names, number, sides }: Waiting, drawing: Drawing): AreaNamePlace | null {
  const { measure, taken } = drawing;
  const inside = (name: FittedName | null, room: ScreenBox) =>
    name && { name, box: boxAgainst(name, room, null), outside: false };
  const room = within(shown);
  const whole = inside(wholeAreaName(names, room, measure, { level: true }), room);
  if (whole) return whole;
  for (const side of sides) {
    const beside = ownRoom({ shown }, side, drawing);
    const name = cutAreaName(names, beside, measure, { level: true });
    const place = name && { name, box: boxAgainst(name, beside, side), outside: true };
    if (place && !taken.some((other) => boxesOverlap(other, place.box))) return place;
  }
  return (
    inside(cutAreaName(names, room, measure, { level: true }), room) ??
    inside(fittedAreaNumber(number, within(box), measure), within(box))
  );
}

function nearestPlace(
  name: FittedName,
  { area, side, next }: { area: Waiting; side: ClearanceSide; next: readonly number[] },
  { bed, seen, taken }: Drawing,
): AreaNamePlace | null {
  const [long, deep] = runsAcross(side) ? [name.widthPx, name.heightPx] : [name.heightPx, name.widthPx];
  const at = middle(area.shown, side);
  // It covers no area still to name on its right, whose line has to pass.
  const limit = Math.min(
    along(within(seen), side).endPx,
    ...next.filter((other) => other > at).map((px) => px - (runsAcross(side) ? LINE_ROOM_PX : HALF_NAME_PX)),
  );
  const startPx = Math.max(along(within(seen), side).startPx, Math.min(at - long / 2, limit - long));
  if (startPx + long > limit || startPx > at || startPx + long < at) return null;
  const stretch = { startPx, endPx: startPx + long };
  const farthest = away(within(seen), side, bed).endPx;
  const tiers = taken
    .filter((other) => along(other, side).startPx < stretch.endPx && along(other, side).endPx > stretch.startPx)
    .map((other) => away(other, side, bed).endPx + TIER_GAP_PX);
  for (const from of [GAP_PX, ...tiers.filter((px) => px > GAP_PX).sort((a, b) => a - b)]) {
    if (from + deep > farthest) return null;
    const box = boxAt(side, bed, stretch, { startPx: from, endPx: from + deep });
    const line = [pointAt(side, bed, at, 0), pointAt(side, bed, at, from)] as const;
    if (!taken.some((other) => boxesOverlap(other, box) || boxesOverlap(other, lineBox(line))))
      return { name, box, outside: true, line };
  }
  return null;
}

// The edges of the bed the area touches, best first: along the bed's long sides, where the room is.
function touchedClearanceSides(area: ScreenBox, bed: ScreenBox): ClearanceSide[] {
  const touches: Record<ClearanceSide, number> = {
    top: area.topPx - bed.topPx,
    bottom: bed.topPx + bed.heightPx - area.topPx - area.heightPx,
    left: area.leftPx - bed.leftPx,
    right: bed.leftPx + bed.widthPx - area.leftPx - area.widthPx,
  };
  const order: ClearanceSide[] =
    bed.heightPx > bed.widthPx ? ['right', 'left', 'top', 'bottom'] : ['top', 'bottom', 'right', 'left'];
  return order.filter((side) => touches[side] < SAME_EDGE_PX);
}

// From the edge of the bed to the edge of the drawing, as long as the part of the area in sight.
const ownRoom = ({ shown }: Pick<Waiting, 'shown'>, side: ClearanceSide, { bed, seen }: NameSurroundings): ScreenBox =>
  boxAt(side, bed, along(within(shown), side), {
    startPx: GAP_PX,
    endPx: Math.max(GAP_PX, away(within(seen), side, bed).endPx),
  });

// Whether this edge runs across the screen, with the names above one another away from it.
const runsAcross = (side: ClearanceSide): boolean => side === 'top' || side === 'bottom';

const along = ({ leftPx, topPx, widthPx, heightPx }: ScreenBox, side: ClearanceSide): Stretch =>
  runsAcross(side) ? { startPx: leftPx, endPx: leftPx + widthPx } : { startPx: topPx, endPx: topPx + heightPx };

const middle = (box: ScreenBox, side: ClearanceSide): number => (along(box, side).startPx + along(box, side).endPx) / 2;

// How far from the edge of the bed a box starts and ends.
function away(box: ScreenBox, side: ClearanceSide, bed: ScreenBox): Stretch {
  if (side === 'top') return { startPx: bed.topPx - box.topPx - box.heightPx, endPx: bed.topPx - box.topPx };
  if (side === 'left') return { startPx: bed.leftPx - box.leftPx - box.widthPx, endPx: bed.leftPx - box.leftPx };
  const edge = side === 'bottom' ? bed.topPx + bed.heightPx : bed.leftPx + bed.widthPx;
  const from = (side === 'bottom' ? box.topPx : box.leftPx) - edge;
  return { startPx: from, endPx: from + (side === 'bottom' ? box.heightPx : box.widthPx) };
}

// The point `awayPx` out from the edge of the bed, `alongPx` along it.
function pointAt(side: ClearanceSide, bed: ScreenBox, alongPx: number, awayPx: number): CanvasPoint {
  if (side === 'top') return { xPx: alongPx, yPx: bed.topPx - awayPx };
  if (side === 'bottom') return { xPx: alongPx, yPx: bed.topPx + bed.heightPx + awayPx };
  if (side === 'left') return { xPx: bed.leftPx - awayPx, yPx: alongPx };
  return { xPx: bed.leftPx + bed.widthPx + awayPx, yPx: alongPx };
}

const boxAt = (side: ClearanceSide, bed: ScreenBox, stretch: Stretch, out: Stretch): ScreenBox =>
  boxOver(pointAt(side, bed, stretch.startPx, out.startPx), pointAt(side, bed, stretch.endPx, out.endPx));

const boxOver = (a: CanvasPoint, b: CanvasPoint): ScreenBox => ({
  leftPx: Math.min(a.xPx, b.xPx),
  topPx: Math.min(a.yPx, b.yPx),
  widthPx: Math.abs(a.xPx - b.xPx),
  heightPx: Math.abs(a.yPx - b.yPx),
});

const lineBox = ([from, to]: readonly [CanvasPoint, CanvasPoint]): ScreenBox => {
  const { leftPx, topPx, widthPx, heightPx } = boxOver(from, to);
  // Wider than the line across it, and no longer than the line along it.
  return widthPx < heightPx
    ? { leftPx: leftPx - LINE_ROOM_PX, topPx, widthPx: 2 * LINE_ROOM_PX, heightPx }
    : { leftPx, topPx: topPx - LINE_ROOM_PX, widthPx, heightPx: 2 * LINE_ROOM_PX };
};

const within = ({ leftPx, topPx, widthPx, heightPx }: ScreenBox): ScreenBox => ({
  leftPx: leftPx + MARGIN_PX,
  topPx: topPx + MARGIN_PX,
  widthPx: widthPx - 2 * MARGIN_PX,
  heightPx: heightPx - 2 * MARGIN_PX,
});

// The label in the middle of its room, but against the bed on the side it stands.
function boxAgainst({ widthPx, heightPx }: FittedName, room: ScreenBox, side: ClearanceSide | null): ScreenBox {
  // How much of the spare room lies left of the label and above it.
  const before = { left: 1, right: 0, top: 1, bottom: 0 };
  const across = side === 'left' || side === 'right' ? before[side] : 0.5;
  const down = side === 'top' || side === 'bottom' ? before[side] : 0.5;
  return {
    leftPx: room.leftPx + (room.widthPx - widthPx) * across,
    topPx: room.topPx + (room.heightPx - heightPx) * down,
    widthPx,
    heightPx,
  };
}
