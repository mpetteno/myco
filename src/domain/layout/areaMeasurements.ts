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

/** The distances of one row area as the plan lays it out: borders, row gaps and plant gaps. */
export function getAreaMeasurements(plan: BedAreaPlan, area: PatternRowArea, bed: GardenDimensions): AreaMeasurement[] {
  const preview = previewPlanting(plan, bed),
    index = rowAreas(plan).findIndex((row) => row.id === area.id);
  const points = preview.points.filter((point) => point.areaIndex === index);
  if (preview.error || !points.length) return [];
  const alongWidth = area.rowDirection === 'width',
    margins = effectiveClearances(rowClearances(area));
  const coords = (along: number, across: number) =>
    alongWidth ? { xCm: along, yCm: across } : { xCm: across, yCm: along };
  const alongOrigin = alongWidth ? area.xCm : area.yCm,
    acrossOrigin = alongWidth ? area.yCm : area.xCm;
  const alongSize = alongWidth ? area.widthCm : area.lengthCm,
    acrossSize = alongWidth ? area.lengthCm : area.widthCm;
  const along = points.map((point) => (alongWidth ? point.xCm : point.yCm)),
    across = [...new Set(points.map((point) => (alongWidth ? point.yCm : point.xCm)))].sort((a, b) => a - b);
  const measurements: AreaMeasurement[] = [];
  const add = (
    id: string,
    kind: AreaMeasurement['kind'],
    start: PointCm,
    end: PointCm,
    recommendedCm: number | null,
  ) => {
    const distanceCm = Math.abs(end.xCm - start.xCm) + Math.abs(end.yCm - start.yCm);
    measurements.push({
      id,
      kind,
      start,
      end,
      recommendedCm,
      distanceCm,
      warning: recommendedCm !== null && distanceCm < recommendedCm,
    });
  };
  const centre = alongOrigin + alongSize / 2,
    midRow = (across[0] + across.at(-1)!) / 2;
  add(
    'row-start',
    'border',
    coords(centre, acrossOrigin),
    coords(centre, across[0]),
    alongWidth ? margins.top : margins.left,
  );
  add(
    'row-end',
    'border',
    coords(centre, across.at(-1)!),
    coords(centre, acrossOrigin + acrossSize),
    alongWidth ? margins.bottom : margins.right,
  );
  add(
    'plant-start',
    'border',
    coords(alongOrigin, midRow),
    coords(Math.min(...along), midRow),
    alongWidth ? margins.left : margins.top,
  );
  add(
    'plant-end',
    'border',
    coords(Math.max(...along), midRow),
    coords(alongOrigin + alongSize, midRow),
    alongWidth ? margins.right : margins.bottom,
  );
  const entries = patternComponents(area.pattern);
  const recommended = (values: readonly (number | null)[]) =>
    values.some((value) => value === null) ? null : Math.max(...(values as readonly number[]));
  for (let row = 1; row < across.length; row++) {
    const adjacent =
      area.pattern.kind === 'alternating'
        ? [entries[(row - 1) % entries.length], entries[row % entries.length]]
        : entries;
    add(
      `row-gap-${row}`,
      'row-gap',
      coords(centre, across[row - 1]),
      coords(centre, across[row]),
      recommended(adjacent.map((entry) => entry.plant.rowSpacingCm)),
    );
  }
  if (area.pattern.kind === 'in-row') {
    const firstRow = points.filter((point) => point.rowIndex === 0);
    for (let i = 1; i < firstRow.length; i++) {
      const before = firstRow[i - 1],
        after = firstRow[i];
      const pair = [before, after].map((point) => entries.find((entry) => entry.id === point.componentId)!);
      add(
        `sequence-gap-${i}`,
        'plant-gap',
        before,
        after,
        recommended(pair.map((entry) => entry.plant.plantSpacingCm)),
      );
    }
  }
  return measurements;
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
