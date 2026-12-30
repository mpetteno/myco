/*
 * Where each bed's name goes on the garden drawing: just outside the bed, so the middle is left
 * to the names of its areas. The first place that keeps clear of the other beds, the composters,
 * the names already placed and the garden's edge is taken: above the bed; for a bed taller than
 * wide on the screen, up its left side; above it, cut to the bed's width. With no room outside,
 * the name goes along the inside of the same edge, and the areas' names keep clear of it.
 * See docs/planting.md, "Names on the drawing".
 */

import type { LayoutFootprint } from '@/domain/layout/bed';
import type { SizeCm } from '@/domain/layout/garden';
import type { PointCm } from '@/domain/layout/geometry';
import { boxesOverlap, boxHolds, planPoint, screenBox } from '@/features/canvas/utils/screenBox';
import type { ScreenBox, ScreenView } from '@/features/canvas/utils/screenBox';

/** A bed to name, and how much width its label asks for and can do with. */
export type NamedBed = {
  readonly bed: LayoutFootprint;
  readonly widthPx: number;
  /** The least width the label keeps where there is no room for all of it. */
  readonly leastWidthPx: number;
};

/** Where a bed's label starts on the plan, its turn there, and the width it may take. */
export type BedNamePlace = {
  readonly start: PointCm;
  readonly rotationDeg: number;
  readonly widthPx: number;
  /** The edge of the bed, as seen on the screen, whose inside the label takes; null outside the bed. */
  readonly inside: 'top' | 'left' | null;
};

type Spot = { readonly box: ScreenBox; readonly upright: boolean; readonly inside: BedNamePlace['inside'] };

/** The height of a bed's label, in pixels. */
export const BED_NAME_HEIGHT_PX = 18;

// Clear of the resize handles, whose radius is 5 px.
const GAP_PX = 6;
const INSET_PX = 4;

/** The place of every bed's name, by the bed's id. `footprints` are the beds and what else stands in the garden. */
export function bedNamePlaces(
  beds: readonly NamedBed[],
  footprints: readonly LayoutFootprint[],
  garden: SizeCm,
  view: ScreenView,
): Map<string, BedNamePlace> {
  const edge = screenBox({ xCm: 0, yCm: 0, ...garden }, view);
  const standing = footprints.map((item) => ({ id: item.id, box: screenBox(item, view) }));
  // The names placed outside their bed so far.
  const written: ScreenBox[] = [];
  const places = new Map<string, BedNamePlace>();
  for (const named of beds) {
    const { id } = named.bed;
    const box = screenBox(named.bed, view);
    const free = (spot: ScreenBox) =>
      boxHolds(edge, spot) &&
      !standing.some((item) => item.id !== id && boxesOverlap(item.box, spot)) &&
      !written.some((name) => boxesOverlap(name, spot));
    const spot = outsideSpots(box, named).find((item) => free(item.box)) ?? insideSpot(box, named);
    if (!spot.inside) written.push(spot.box);
    places.set(id, placed(spot, view));
  }
  return places;
}

// The places outside a bed, best first.
function outsideSpots(bed: ScreenBox, { widthPx, leastWidthPx }: NamedBed): Spot[] {
  const above = (width: number): Spot => ({
    box: {
      leftPx: bed.leftPx,
      topPx: bed.topPx - GAP_PX - BED_NAME_HEIGHT_PX,
      widthPx: width,
      heightPx: BED_NAME_HEIGHT_PX,
    },
    upright: false,
    inside: null,
  });
  const beside: Spot = {
    box: {
      leftPx: bed.leftPx - GAP_PX - BED_NAME_HEIGHT_PX,
      topPx: bed.topPx,
      widthPx: BED_NAME_HEIGHT_PX,
      heightPx: widthPx,
    },
    upright: true,
    inside: null,
  };
  return [
    above(widthPx),
    ...(bed.heightPx > bed.widthPx && widthPx <= bed.heightPx ? [beside] : []),
    ...(widthPx > bed.widthPx && bed.widthPx >= leastWidthPx ? [above(bed.widthPx)] : []),
  ];
}

function insideSpot(bed: ScreenBox, { widthPx, leastWidthPx }: NamedBed): Spot {
  const upright = bed.heightPx > bed.widthPx;
  const side = Math.max(bed.heightPx, bed.widthPx) - 2 * INSET_PX;
  const width = Math.min(widthPx, Math.max(leastWidthPx, side));
  return {
    box: {
      leftPx: bed.leftPx + (upright ? 0 : INSET_PX),
      topPx: bed.topPx + (upright ? INSET_PX : 0),
      widthPx: upright ? BED_NAME_HEIGHT_PX : width,
      heightPx: upright ? width : BED_NAME_HEIGHT_PX,
    },
    upright,
    inside: upright ? 'left' : 'top',
  };
}

// An upright label reads from the bottom of its box to the top.
function placed({ box, upright, inside }: Spot, view: ScreenView): BedNamePlace {
  return {
    start: planPoint({ xPx: box.leftPx, yPx: box.topPx + (upright ? box.heightPx : 0) }, view),
    rotationDeg: (upright ? -90 : 0) - view.rotationDeg,
    widthPx: upright ? box.heightPx : box.widthPx,
    inside,
  };
}
