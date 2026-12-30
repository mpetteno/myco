/*
 * The layout's geometry, in cm on the axes of a garden or a bed, from its top-left corner:
 * points and rectangles; whether two rectangles overlap, what they share and what is left of
 * one once the other is taken out; how far apart they are; whether a rectangle fits a size; what faces a side of a
 * rectangle; and an area seen along its rows and across them. Rectangles that only touch do
 * not overlap, as the database judges them (`private.overlaps`). See docs/planting.md,
 * "Persistence and geometry".
 */

import type { RowDirection } from './areaRows';
import type { SizeCm } from './garden';
import type { ClearanceSide } from './plantClearances';

/** A point, in cm. */
export type PointCm = { readonly xCm: number; readonly yCm: number };

/** A rectangle, in cm: a bed, an area, a composter, a stretch of ground. */
export type RectCm = PointCm & SizeCm;

/** How a rectangle faces a side of another: the gap between them and the stretch of the side they share. */
export type Facing = { readonly gapCm: number; readonly startCm: number; readonly endCm: number };

// An area seen along its rows and across them: where each starts and how long it is, in cm.
/** The two ways a straight line runs on a drawing. */
export const lineDirections = ['vertical', 'horizontal'] as const;
export type LineDirection = (typeof lineDirections)[number];

export type RowFrame = {
  /** Whether the rows run along the width of the bed. */
  readonly alongWidth: boolean;
  readonly alongOriginCm: number;
  readonly acrossOriginCm: number;
  readonly alongSizeCm: number;
  readonly acrossSizeCm: number;
};

// For each side: the axis it lies across, the size on that axis, the axis along it, and whether
// it is the near side of the axis.
const sides = {
  left: { axis: 'xCm', size: 'widthCm', along: 'yCm', alongSize: 'lengthCm', near: true },
  right: { axis: 'xCm', size: 'widthCm', along: 'yCm', alongSize: 'lengthCm', near: false },
  top: { axis: 'yCm', size: 'lengthCm', along: 'xCm', alongSize: 'widthCm', near: true },
  bottom: { axis: 'yCm', size: 'lengthCm', along: 'xCm', alongSize: 'widthCm', near: false },
} as const satisfies Record<ClearanceSide, object>;

export function overlaps(a: RectCm, b: RectCm): boolean {
  return (
    a.xCm < b.xCm + b.widthCm && a.xCm + a.widthCm > b.xCm && a.yCm < b.yCm + b.lengthCm && a.yCm + a.lengthCm > b.yCm
  );
}

/** The ground two rectangles share; null when they only touch or lie apart. */
export function intersect(a: RectCm, b: RectCm): RectCm | null {
  const xCm = Math.max(a.xCm, b.xCm),
    yCm = Math.max(a.yCm, b.yCm);
  const widthCm = Math.min(a.xCm + a.widthCm, b.xCm + b.widthCm) - xCm;
  const lengthCm = Math.min(a.yCm + a.lengthCm, b.yCm + b.lengthCm) - yCm;
  return widthCm > 0 && lengthCm > 0 ? { xCm, yCm, widthCm, lengthCm } : null;
}

/** What is left of `a` once `b` is taken out, as up to four rectangles: above, below, left and right. */
export function subtract(a: RectCm, b: RectCm): RectCm[] {
  const hit = intersect(a, b);
  if (!hit) return [a];
  return [
    { ...a, lengthCm: hit.yCm - a.yCm },
    { ...a, yCm: hit.yCm + hit.lengthCm, lengthCm: a.yCm + a.lengthCm - hit.yCm - hit.lengthCm },
    { xCm: a.xCm, yCm: hit.yCm, widthCm: hit.xCm - a.xCm, lengthCm: hit.lengthCm },
    {
      xCm: hit.xCm + hit.widthCm,
      yCm: hit.yCm,
      widthCm: a.xCm + a.widthCm - hit.xCm - hit.widthCm,
      lengthCm: hit.lengthCm,
    },
  ].filter((part) => part.widthCm > 0 && part.lengthCm > 0);
}

/** Whether a rectangle lies within a size laid from the corner, its edges on the size's included. */
export function contains(size: SizeCm, rect: RectCm): boolean {
  return (
    rect.xCm >= 0 &&
    rect.yCm >= 0 &&
    rect.xCm <= size.widthCm - rect.widthCm &&
    rect.yCm <= size.lengthCm - rect.lengthCm
  );
}

export const areaCm2 = (rect: RectCm): number => rect.widthCm * rect.lengthCm;

/** The shortest way between two rectangles, edge to edge: 0 when they touch or overlap. */
export function distanceCm(a: RectCm, b: RectCm): number {
  const across = Math.max(0, a.xCm - b.xCm - b.widthCm, b.xCm - a.xCm - a.widthCm);
  const along = Math.max(0, a.yCm - b.yCm - b.lengthCm, b.yCm - a.yCm - a.lengthCm);
  return Math.hypot(across, along);
}

/** How `other` faces one side of `rect`: in front of it, touching or further, and sharing a stretch of it; null otherwise. */
export function facing(rect: RectCm, other: RectCm, side: ClearanceSide): Facing | null {
  const { axis, size, along, alongSize, near } = sides[side];
  const gapCm = near ? rect[axis] - other[axis] - other[size] : other[axis] - rect[axis] - rect[size];
  const start = Math.max(rect[along], other[along]);
  const end = Math.min(rect[along] + rect[alongSize], other[along] + other[alongSize]);
  return gapCm >= 0 && end > start ? { gapCm, startCm: start, endCm: end } : null;
}

export function rowFrame(area: RectCm & { readonly rowDirection: RowDirection }): RowFrame {
  const alongWidth = area.rowDirection === 'width';
  return {
    alongWidth,
    alongOriginCm: alongWidth ? area.xCm : area.yCm,
    acrossOriginCm: alongWidth ? area.yCm : area.xCm,
    alongSizeCm: alongWidth ? area.widthCm : area.lengthCm,
    acrossSizeCm: alongWidth ? area.lengthCm : area.widthCm,
  };
}

/** The point at a distance along the rows and across them, on the bed's axes. */
export function framePoint({ alongWidth }: Pick<RowFrame, 'alongWidth'>, along: number, across: number): PointCm {
  return alongWidth ? { xCm: along, yCm: across } : { xCm: across, yCm: along };
}
