/*
 * Where each composter's name goes on the garden drawing, level with the screen: the first place
 * that keeps clear of the beds, the composters and the names already placed. Just under the
 * composter, in the middle of it; else above it, to its right or to its left; else under or above
 * it, cut to the composter's own width. With no room at all the name is left out until the view is
 * closer. The beds' names then keep clear of these. See docs/planting.md, "Names on the drawing".
 */

import type { LayoutFootprint } from '@/domain/layout/bed';
import { boxesOverlap, screenBox } from '@/features/canvas/utils/screenBox';
import type { ScreenBox, ScreenView } from '@/features/canvas/utils/screenBox';
import { textWidthPx } from '@/features/canvas/utils/textWidth';

/** A composter to name: the square it takes, and the width its name asks for. */
export type NamedComposter = { readonly composter: LayoutFootprint; readonly widthPx: number };

/** The height of a composter's name, in pixels. */
export const COMPOSTER_NAME_HEIGHT_PX = 18;
export const COMPOSTER_NAME_FONT_PX = 13;

const MOST_WIDTH_PX = 200;

// The least a name cut to its composter's width keeps.
const LEAST_WIDTH_PX = 48;
const GAP_PX = 6;

/** The width a composter's name asks for: the whole of it, up to 200 px. */
export function composterNameWidthPx(name: string): number {
  // The outline adds a pixel on each side of the name.
  return Math.min(Math.ceil(textWidthPx(name, COMPOSTER_NAME_FONT_PX)) + 4, MOST_WIDTH_PX);
}

/**
 * The box of every composter's name on the screen, by the composter's id; a name with no room has
 * none. `standing` are the beds and the composters of the garden.
 */
export function composterNamePlaces(
  composters: readonly NamedComposter[],
  view: ScreenView,
  standing: readonly LayoutFootprint[],
): Map<string, ScreenBox> {
  const taken = standing.map((item) => screenBox(item, view));
  const places = new Map<string, ScreenBox>();
  for (const named of composters) {
    const spot = spots(screenBox(named.composter, view), named.widthPx).find(
      (box) => !taken.some((other) => boxesOverlap(other, box)),
    );
    if (!spot) continue;
    taken.push(spot);
    places.set(named.composter.id, spot);
  }
  return places;
}

// The places around a composter, best first. Each stands a gap away from it, so never over the composter itself.
function spots(composter: ScreenBox, widthPx: number): ScreenBox[] {
  const middlePx = composter.topPx + (composter.heightPx - COMPOSTER_NAME_HEIGHT_PX) / 2;
  const underPx = composter.topPx + composter.heightPx + GAP_PX;
  const abovePx = composter.topPx - GAP_PX - COMPOSTER_NAME_HEIGHT_PX;
  const centred = (topPx: number, width: number): ScreenBox => ({
    leftPx: composter.leftPx + (composter.widthPx - width) / 2,
    topPx,
    widthPx: width,
    heightPx: COMPOSTER_NAME_HEIGHT_PX,
  });
  const beside = (leftPx: number): ScreenBox => ({
    leftPx,
    topPx: middlePx,
    widthPx,
    heightPx: COMPOSTER_NAME_HEIGHT_PX,
  });
  const cut = widthPx > composter.widthPx && composter.widthPx >= LEAST_WIDTH_PX;
  return [
    centred(underPx, widthPx),
    centred(abovePx, widthPx),
    beside(composter.leftPx + composter.widthPx + GAP_PX),
    beside(composter.leftPx - GAP_PX - widthPx),
    ...(cut ? [centred(underPx, composter.widthPx), centred(abovePx, composter.widthPx)] : []),
  ];
}
