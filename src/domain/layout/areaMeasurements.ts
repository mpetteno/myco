/*
 * The distances shown for a row area, in cm: from each edge to its plants, between its rows
 * and, in an in-row pattern, between neighbouring plants. Each warns when it is smaller than
 * the edge's clearance or the crops' recommended spacing. Where whole rows alternate, the
 * distance between rows is the one between rows of the same crop. Rows that cannot be drawn
 * have none. See docs/planting.md, "Placement and overrides".
 */

import { rowClearanceSettings } from './areaPlan';
import type { PatternRowArea } from './areaPlan';
import type { RowDirection } from './areaRows';
import { framePoint, rowFrame } from './geometry';
import type { PointCm, RowFrame } from './geometry';
import type { PlanPreview } from './planPreview';
import type { PatternPoint } from './planPreviewRows';
import { clearancesOrDefault } from './plantClearances';
import type { ClearanceSide } from './plantClearances';
import { patternComponents, sameCropRows } from './rowPattern';

// What a distance drawn on an area is measured between.
const areaMeasurementKinds = ['border', 'row-gap', 'plant-gap', 'area-gap'] as const;

export type AreaMeasurement = {
  readonly id: string;
  readonly kind: (typeof areaMeasurementKinds)[number];
  readonly distanceCm: number;
  readonly recommendedCm: number | null;
  readonly warning: boolean;
  readonly start: PointCm;
  readonly end: PointCm;
};

// With more gaps than this, only the first, the last, the smallest, the largest and the one
// furthest below its recommendation are shown.
const MAX_GAPS_SHOWN = 4;

/**
 * The distances of one row area as a preview of its plan lays it out: borders, row gaps and
 * plant gaps.
 */
export function areaMeasurements(area: PatternRowArea, preview: PlanPreview): AreaMeasurement[] {
  const points = preview.areas.get(area.id)?.points ?? [];
  if (!points.length) return [];
  const frame = rowFrame(area);
  const across = [...new Set(points.map((point) => (frame.alongWidth ? point.yCm : point.xCm)))].sort((a, b) => a - b);
  // The real index of each drawn row: a row waiting or cleared leaves a gap in the drawing, not in the pattern.
  const rowIndexAt = new Map(points.map((point) => [frame.alongWidth ? point.yCm : point.xCm, point.rowIndex]));
  return [
    ...borderMeasurements(area, frame, points, across),
    ...rowGapMeasurements(area, frame, across, (position) => rowIndexAt.get(position) ?? 0),
    ...plantGapMeasurements(area, points),
  ];
}

/**
 * The distance from each side of a row area to its plants as planned: `planned` is the planned
 * preview of its plan, every position of the layout, planted, waiting or cleared, as the
 * clearance fields edit them. The fields and the bed summary both show this. No side has a value
 * when the plan's rows cannot be laid out.
 */
export function areaClearances(area: PatternRowArea, planned: PlanPreview): Partial<Record<ClearanceSide, number>> {
  return measuredClearances(areaMeasurements(area, planned), area);
}

export function measuredClearances(
  measurements: readonly AreaMeasurement[],
  area: { rowDirection: RowDirection },
): Partial<Record<ClearanceSide, number>> {
  const sides = area.rowDirection === 'width' ? ['top', 'bottom', 'left', 'right'] : ['left', 'right', 'top', 'bottom'];
  return Object.fromEntries(
    ['row-start', 'row-end', 'plant-start', 'plant-end'].map((id, index) => [
      sides[index],
      measurements.find((item) => item.id === id)?.distanceCm,
    ]),
  );
}

export function visibleAreaMeasurements(all: readonly AreaMeasurement[]): readonly AreaMeasurement[] {
  const borders = all.filter((item) => item.kind === 'border' || item.kind === 'area-gap'),
    gaps = all.filter((item) => item.kind !== 'border' && item.kind !== 'area-gap');
  if (gaps.length <= MAX_GAPS_SHOWN) return all;
  const min = gaps.reduce((a, b) => (a.distanceCm <= b.distanceCm ? a : b));
  const max = gaps.reduce((a, b) => (a.distanceCm >= b.distanceCm ? a : b));
  const tightest = gaps.reduce((a, b) => (slackCm(a) <= slackCm(b) ? a : b));
  const shown = [gaps[0], min, max, tightest, gaps[gaps.length - 1]];
  return [...borders, ...new Map(shown.map((item) => [item.id, item])).values()];
}

// How far a gap is above its recommendation: below zero when it warns. A gap with none is never the tightest.
const slackCm = ({ distanceCm, recommendedCm }: AreaMeasurement) =>
  recommendedCm === null ? Number.POSITIVE_INFINITY : distanceCm - recommendedCm;

// From each edge to the nearest plants: across the rows at the area's middle, along them at the middle row.
function borderMeasurements(
  area: PatternRowArea,
  frame: RowFrame,
  points: readonly PatternPoint[],
  across: readonly number[],
): AreaMeasurement[] {
  const { alongWidth, alongOriginCm, acrossOriginCm, alongSizeCm: alongSize, acrossSizeCm } = frame;
  const margins = clearancesOrDefault(rowClearanceSettings(area));
  const along = points.map((point) => (alongWidth ? point.xCm : point.yCm));
  const lastRow = across[across.length - 1];
  const centre = alongOriginCm + alongSize / 2,
    midRow = (across[0] + lastRow) / 2;
  return [
    measurement({
      id: 'row-start',
      start: framePoint(frame, centre, acrossOriginCm),
      end: framePoint(frame, centre, across[0]),
      recommendedCm: alongWidth ? margins.top : margins.left,
    }),
    measurement({
      id: 'row-end',
      start: framePoint(frame, centre, lastRow),
      end: framePoint(frame, centre, acrossOriginCm + acrossSizeCm),
      recommendedCm: alongWidth ? margins.bottom : margins.right,
    }),
    measurement({
      id: 'plant-start',
      start: framePoint(frame, alongOriginCm, midRow),
      end: framePoint(frame, Math.min(...along), midRow),
      recommendedCm: alongWidth ? margins.left : margins.top,
    }),
    measurement({
      id: 'plant-end',
      start: framePoint(frame, Math.max(...along), midRow),
      end: framePoint(frame, alongOriginCm + alongSize, midRow),
      recommendedCm: alongWidth ? margins.right : margins.bottom,
    }),
  ];
}

// The gap from each row to the next one drawn with the same crop, against the crops in those two
// rows: the neighbouring row, unless whole rows alternate. Where they do, the gaps of each crop
// run along a line of their own, so that those of two crops do not cover each other.
function rowGapMeasurements(
  area: PatternRowArea,
  frame: RowFrame,
  across: readonly number[],
  rowIndex: (position: number) => number,
): AreaMeasurement[] {
  const components = patternComponents(area.pattern);
  const alternating = area.pattern.kind === 'alternating';
  const crops = alternating ? [...new Set(components.map((component) => component.crop.id))] : [''];
  const measurements: AreaMeasurement[] = [];
  for (const [row, position] of across.entries()) {
    const from = rowIndex(position);
    const next = across.findIndex((later, index) => index > row && sameCropRows(area.pattern, from, rowIndex(later)));
    if (next < 0) continue;
    const measured = alternating
      ? [components[from % components.length], components[rowIndex(across[next]) % components.length]]
      : components;
    const line = alternating ? crops.indexOf(measured[0].crop.id) + 1 : 1;
    const along = frame.alongOriginCm + (frame.alongSizeCm * line) / (crops.length + 1);
    measurements.push(
      measurement({
        id: `row-gap-${next}`,
        kind: 'row-gap',
        start: framePoint(frame, along, position),
        end: framePoint(frame, along, across[next]),
        recommendedCm: recommended(measured.map((component) => component.crop.rowSpacingCm)),
      }),
    );
  }
  return measurements;
}

// In an in-row pattern, the gap between neighbouring plants of the first row.
function plantGapMeasurements(area: PatternRowArea, points: readonly PatternPoint[]): AreaMeasurement[] {
  if (area.pattern.kind !== 'in-row') return [];
  const components = patternComponents(area.pattern);
  const firstRow = points.filter((point) => point.rowIndex === 0);
  const measurements: AreaMeasurement[] = [];
  for (let index = 1; index < firstRow.length; index++) {
    const before = firstRow[index - 1],
      after = firstRow[index];
    // A crop missing from the pattern makes the pair's recommendation unknown.
    const spacings = [before, after].map(
      (point) => components.find((component) => component.id === point.componentId)?.crop.plantSpacingCm ?? null,
    );
    measurements.push(
      measurement({
        id: `sequence-gap-${index}`,
        kind: 'plant-gap',
        start: before,
        end: after,
        recommendedCm: recommended(spacings),
      }),
    );
  }
  return measurements;
}

// The widest spacing of the crops, or null when one of them has none.
function recommended(values: readonly (number | null)[]): number | null {
  const known = values.filter((value) => value !== null);
  return known.length < values.length ? null : Math.max(...known);
}

function measurement({
  id,
  kind = 'border',
  start,
  end,
  recommendedCm,
}: {
  id: string;
  kind?: AreaMeasurement['kind'];
  start: PointCm;
  end: PointCm;
  recommendedCm: number | null;
}): AreaMeasurement {
  const distanceCm = Math.abs(end.xCm - start.xCm) + Math.abs(end.yCm - start.yCm);
  return {
    id,
    kind,
    start,
    end,
    recommendedCm,
    distanceCm,
    warning: recommendedCm !== null && distanceCm < recommendedCm,
  };
}
