/*
 * Where the position picker draws each plant, and which one an arrow key goes to. The drawing
 * keeps the rows and the order of the plants, not the distances: along a row and across the
 * rows it is stretched until two neighbours are a fingertip apart, and it starts and ends at
 * the plants it shows, so a page of a long list has no empty ground before it.
 */

import type { PatternPoint } from '@/domain/layout/planPreviewRows';

/** One plant position as the picker draws it. */
export type PickerPoint = Pick<PatternPoint, 'positionId' | 'crop' | 'xCm' | 'yCm' | 'rowIndex'>;

/** How far apart two neighbours are drawn at least, and how large the spot of each is. */
export const SPOT_PX = 44;

/** The smallest size of the drawing, from the middle of its first plant to the middle of its last. */
export type PickerDrawing = { readonly widthPx: number; readonly heightPx: number; readonly bounds: Bounds };

type Bounds = { readonly left: Span; readonly top: Span };
type Span = { readonly start: number; readonly size: number };
type Axis = 'xCm' | 'yCm';

const arrows: Partial<Record<string, { axis: Axis; step: 1 | -1 }>> = {
  ArrowRight: { axis: 'xCm', step: 1 },
  ArrowLeft: { axis: 'xCm', step: -1 },
  ArrowDown: { axis: 'yCm', step: 1 },
  ArrowUp: { axis: 'yCm', step: -1 },
};

/** The drawing of the plants of one page. */
export function pickerDrawing(points: readonly PickerPoint[]): PickerDrawing {
  const { along, across } = rowAxes(points);
  const rows = rowsOf(points);
  const plantGap = Math.min(...rows.map((row) => leastGap(row.map((point) => point[along]))));
  const rowGap = leastGap(rows.map(([first]) => first[across]));
  const gaps = along === 'xCm' ? { left: plantGap, top: rowGap } : { left: rowGap, top: plantGap };
  const bounds = { left: span(points, 'xCm'), top: span(points, 'yCm') };
  return {
    widthPx: Math.ceil((SPOT_PX * bounds.left.size) / gaps.left),
    heightPx: Math.ceil((SPOT_PX * bounds.top.size) / gaps.top),
    bounds,
  };
}

/** Where a plant is in the drawing, from 0 to 1 on each side; a single column or row is in the middle. */
export function placeInDrawing(point: PickerPoint, { bounds }: PickerDrawing): { left: number; top: number } {
  return { left: share(point.xCm, bounds.left), top: share(point.yCm, bounds.top) };
}

/**
 * The plant a key goes to from `from`: an arrow to the next one in its row, or to the nearest
 * one of the next row; Home and End to the ends of the row. Undefined for any other key, and
 * when there is none that way.
 */
export function plantAtKey(points: readonly PickerPoint[], from: PickerPoint, key: string): string | undefined {
  const { along, across } = rowAxes(points);
  const row = points.filter((point) => point.rowIndex === from.rowIndex).sort((a, b) => a[along] - b[along]);
  if (key === 'Home') return row[0]?.positionId;
  if (key === 'End') return row.at(-1)?.positionId;
  const arrow = arrows[key];
  if (!arrow) return undefined;
  const { axis, step } = arrow;
  if (axis === along) return ahead(row, from, along, step)[0]?.positionId;
  const beyond = ahead(points, from, across, step);
  return beyond
    .filter((point) => point.rowIndex === beyond[0].rowIndex)
    .sort((a, b) => Math.abs(a[along] - from[along]) - Math.abs(b[along] - from[along]))[0]?.positionId;
}

// The axis the rows run along, and the one across them. A row is longer than it is deep; plants
// that stand one to a row are spread across the rows instead.
function rowAxes(points: readonly PickerPoint[]): { along: Axis; across: Axis } {
  const row = rowsOf(points).find((plants) => plants.length > 1);
  const measured = row ?? points;
  const wide = span(measured, 'xCm').size >= span(measured, 'yCm').size;
  return wide === !!row ? { along: 'xCm', across: 'yCm' } : { along: 'yCm', across: 'xCm' };
}

function rowsOf(points: readonly PickerPoint[]): PickerPoint[][] {
  const rows = new Map<number, PickerPoint[]>();
  for (const point of points) rows.set(point.rowIndex, [...(rows.get(point.rowIndex) ?? []), point]);
  return [...rows.values()];
}

// The plants after `from` on an axis, or before it, the nearest first.
function ahead(points: readonly PickerPoint[], from: PickerPoint, axis: Axis, step: 1 | -1): PickerPoint[] {
  return points.filter((point) => (point[axis] - from[axis]) * step > 0).sort((a, b) => (a[axis] - b[axis]) * step);
}

// The smallest distance between two neighbours; endless when there are no two.
function leastGap(places: readonly number[]): number {
  const sorted = [...new Set(places)].sort((a, b) => a - b);
  return Math.min(Infinity, ...sorted.slice(1).map((place, index) => place - sorted[index]));
}

function span(points: readonly PickerPoint[], axis: Axis): Span {
  const places = points.map((point) => point[axis]);
  const start = Math.min(...places);
  return { start, size: Math.max(...places) - start };
}

function share(place: number, { start, size }: Span): number {
  return size ? (place - start) / size : 1 / 2;
}
