/*
 * The distances shown for a row area, in cm: from each edge to its plants, between its rows
 * and, in an in-row pattern, between neighbouring plants. Each warns when it is smaller than
 * the edge's clearance or the crops' recommended spacing. Rows that cannot be drawn have none.
 * See docs/planting.md, "Placement and overrides".
 */

import { rowAreas, rowClearances } from './areaPlan';
import type { BedAreaPlan, PatternRowArea } from './areaPlan';
import { balancedAreaLayout } from './balancedAreaLayout';
import type { RowLayoutArea } from './balancedAreaLayout';
import type { GardenDimensions } from './garden';
import { effectiveClearances } from './plantClearances';
import type { ClearanceSide } from './plantClearances';
import { previewPlanting } from './plantingGeometry';
import type { PlantingPreview } from './plantingGeometry';
import { MAX_PREVIEW_PLANTS } from './plantingPlan';
import type { RowDirection } from './plantingPlan';
import { patternComponents } from './rowPattern';

type PointCm = { readonly xCm: number; readonly yCm: number };

export type AreaMeasurement = {
  readonly id: string;
  readonly kind: 'border' | 'row-gap' | 'plant-gap' | 'area-gap';
  readonly distanceCm: number;
  readonly recommendedCm: number | null;
  readonly warning: boolean;
  readonly start: PointCm;
  readonly end: PointCm;
};

// With more gaps than this, only the first, the last, the smallest and the largest are shown.
const MAX_GAPS_SHOWN = 4;

// An area's extent along and across its rows, in cm on the bed.
type AreaFrame = {
  readonly alongWidth: boolean;
  readonly alongOrigin: number;
  readonly acrossOrigin: number;
  readonly alongSize: number;
  readonly acrossSize: number;
};

type AreaPoint = PlantingPreview['points'][number];

/** The distances of one row area as the plan lays it out: borders, row gaps and plant gaps. */
export function getAreaMeasurements(plan: BedAreaPlan, area: PatternRowArea, bed: GardenDimensions): AreaMeasurement[] {
  const preview = previewPlanting(plan, bed),
    index = rowAreas(plan).findIndex((row) => row.id === area.id);
  const points = preview.points.filter((point) => point.areaIndex === index);
  if (preview.error || !points.length) return [];
  const frame = areaFrame(area);
  const across = [...new Set(points.map((point) => (frame.alongWidth ? point.yCm : point.xCm)))].sort((a, b) => a - b);
  // The real index of each drawn row: a row waiting or cleared leaves a gap in the drawing, not in the pattern.
  const rowIndexAt = new Map(points.map((point) => [frame.alongWidth ? point.yCm : point.xCm, point.rowIndex]));
  return [
    ...borderMeasurements(area, frame, points, across),
    ...rowGapMeasurements(area, frame, across, (position) => rowIndexAt.get(position) ?? 0),
    ...plantGapMeasurements(area, points),
  ];
}

/** The distance from each edge of a row area to its plants, from the area's own layout alone.
 * Unlike getAreaMeasurements it ignores the rest of the plan and which positions are occupied. */
export function layoutClearances(area: RowLayoutArea): Partial<Record<ClearanceSide, number>> {
  const layout = balancedAreaLayout(area);
  if (
    layout.error ||
    layout.rows < 1 ||
    layout.columns < 1 ||
    !Number.isFinite(layout.rows) ||
    !Number.isFinite(layout.columns) ||
    layout.rows * layout.columns > MAX_PREVIEW_PLANTS
  )
    return {};
  const { alongWidth, alongStart, columns, plantStep, rows, rowPosition } = layout;
  const alongOrigin = alongWidth ? area.xCm : area.yCm,
    acrossOrigin = alongWidth ? area.yCm : area.xCm;
  const alongSize = alongWidth ? area.widthCm : area.lengthCm,
    acrossSize = alongWidth ? area.lengthCm : area.widthCm;
  const rowStart = Math.abs(rowPosition(0) - acrossOrigin),
    rowEnd = Math.abs(acrossOrigin + acrossSize - rowPosition(rows - 1));
  const plantStart = Math.abs(alongStart - alongOrigin),
    plantEnd = Math.abs(alongOrigin + alongSize - (alongStart + (columns - 1) * plantStep));
  return alongWidth
    ? { top: rowStart, bottom: rowEnd, left: plantStart, right: plantEnd }
    : { left: rowStart, right: rowEnd, top: plantStart, bottom: plantEnd };
}

export function actualClearances(
  measurements: readonly AreaMeasurement[],
  area: { rowDirection: RowDirection },
): Record<string, number | undefined> {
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
  return [...borders, ...new Map([gaps[0], min, max, gaps.at(-1)!].map((item) => [item.id, item])).values()];
}

function areaFrame(area: PatternRowArea): AreaFrame {
  const alongWidth = area.rowDirection === 'width';
  return {
    alongWidth,
    alongOrigin: alongWidth ? area.xCm : area.yCm,
    acrossOrigin: alongWidth ? area.yCm : area.xCm,
    alongSize: alongWidth ? area.widthCm : area.lengthCm,
    acrossSize: alongWidth ? area.lengthCm : area.widthCm,
  };
}

// A position along and across the rows, in bed coordinates.
function coords({ alongWidth }: AreaFrame, along: number, across: number): PointCm {
  return alongWidth ? { xCm: along, yCm: across } : { xCm: across, yCm: along };
}

// From each edge to the nearest plants: across the rows at the area's middle, along them at the middle row.
function borderMeasurements(
  area: PatternRowArea,
  frame: AreaFrame,
  points: readonly AreaPoint[],
  across: readonly number[],
): AreaMeasurement[] {
  const { alongWidth, alongOrigin, acrossOrigin, alongSize, acrossSize } = frame;
  const margins = effectiveClearances(rowClearances(area));
  const along = points.map((point) => (alongWidth ? point.xCm : point.yCm));
  const centre = alongOrigin + alongSize / 2,
    midRow = (across[0] + across.at(-1)!) / 2;
  return [
    measurement({
      id: 'row-start',
      start: coords(frame, centre, acrossOrigin),
      end: coords(frame, centre, across[0]),
      recommendedCm: alongWidth ? margins.top : margins.left,
    }),
    measurement({
      id: 'row-end',
      start: coords(frame, centre, across.at(-1)!),
      end: coords(frame, centre, acrossOrigin + acrossSize),
      recommendedCm: alongWidth ? margins.bottom : margins.right,
    }),
    measurement({
      id: 'plant-start',
      start: coords(frame, alongOrigin, midRow),
      end: coords(frame, Math.min(...along), midRow),
      recommendedCm: alongWidth ? margins.left : margins.top,
    }),
    measurement({
      id: 'plant-end',
      start: coords(frame, Math.max(...along), midRow),
      end: coords(frame, alongOrigin + alongSize, midRow),
      recommendedCm: alongWidth ? margins.right : margins.bottom,
    }),
  ];
}

// The gap between each pair of neighbouring rows, against the crops in those rows.
function rowGapMeasurements(
  area: PatternRowArea,
  frame: AreaFrame,
  across: readonly number[],
  rowIndex: (position: number) => number,
): AreaMeasurement[] {
  const entries = patternComponents(area.pattern);
  const centre = frame.alongOrigin + frame.alongSize / 2;
  const measurements: AreaMeasurement[] = [];
  for (let row = 1; row < across.length; row++) {
    const adjacent =
      area.pattern.kind === 'alternating'
        ? [entries[rowIndex(across[row - 1]) % entries.length], entries[rowIndex(across[row]) % entries.length]]
        : entries;
    measurements.push(
      measurement({
        id: `row-gap-${row}`,
        kind: 'row-gap',
        start: coords(frame, centre, across[row - 1]),
        end: coords(frame, centre, across[row]),
        recommendedCm: recommended(adjacent.map((entry) => entry.plant.rowSpacingCm)),
      }),
    );
  }
  return measurements;
}

// In an in-row pattern, the gap between neighbouring plants of the first row.
function plantGapMeasurements(area: PatternRowArea, points: readonly AreaPoint[]): AreaMeasurement[] {
  if (area.pattern.kind !== 'in-row') return [];
  const entries = patternComponents(area.pattern);
  const firstRow = points.filter((point) => point.rowIndex === 0);
  const measurements: AreaMeasurement[] = [];
  for (let i = 1; i < firstRow.length; i++) {
    const before = firstRow[i - 1],
      after = firstRow[i];
    const pair = [before, after].map((point) => entries.find((entry) => entry.id === point.componentId)!);
    measurements.push(
      measurement({
        id: `sequence-gap-${i}`,
        kind: 'plant-gap',
        start: before,
        end: after,
        recommendedCm: recommended(pair.map((entry) => entry.plant.plantSpacingCm)),
      }),
    );
  }
  return measurements;
}

// The widest spacing of the crops, or null when one of them has none.
function recommended(values: readonly (number | null)[]): number | null {
  return values.some((value) => value === null) ? null : Math.max(...(values as readonly number[]));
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
