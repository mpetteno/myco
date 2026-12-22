/*
 * The plants of a plan's rows: every point, row guide, crop region and spacing warning,
 * built from the row layouts of rows that passed their checks. planPreview.ts is the one
 * entry point that checks them and calls it. See docs/areas.md.
 */

import type { Mutable } from '@/shared/types/mutable';

import type { PatternRowArea } from './areaPlan';
import type { Stretch } from './balancedAreaLayout';
import type { BedBounds } from './bed';
import { framePoint } from './geometry';
import type { PointCm } from './geometry';
import type { Band, PatternRowLayout } from './patternLayout';
import { withoutUnplanted } from './plantedPreview';
import type { PlantSnapshot } from './plantingPlan';
import { inRowComponentIndex, patternComponents, plantPositionId } from './rowPattern';
import type { InRowSequence, RowComponent } from './rowPattern';

export type PatternPoint = {
  readonly xCm: number;
  readonly yCm: number;
  readonly areaId: string;
  readonly rowIndex: number;
  readonly componentId: string;
  readonly crop: PlantSnapshot;
  readonly positionId: string;
};

export type PatternGuide = {
  readonly areaId: string;
  readonly rowIndex: number;
  readonly componentId: string;
  readonly crop: PlantSnapshot;
  readonly x1Cm: number;
  readonly y1Cm: number;
  readonly x2Cm: number;
  readonly y2Cm: number;
};

export type PatternWarning = {
  readonly areaId: string;
  readonly rowIndex: number;
  readonly componentIds: readonly string[];
  readonly kind: 'row-spacing' | 'plant-spacing' | 'transition-spacing';
  readonly actualCm: number;
  readonly recommendedCm: number;
};

export type PatternRegion = BedBounds & {
  readonly areaId: string;
  readonly componentId: string;
  readonly crop: PlantSnapshot;
};

/** The plants of one crop of a row pattern. */
export type CropCount = { readonly componentId: string; readonly crop: PlantSnapshot; readonly plants: number };

/** The plants and rows of one row area, and its plants by crop. */
export type AreaCount = {
  readonly areaId: string;
  readonly plants: number;
  readonly rows: number;
  readonly components: readonly CropCount[];
};

/** What the rows draw, each item with its area's id, and the counts of each area in the rows' order. */
export type PatternRows = {
  readonly points: readonly PatternPoint[];
  readonly rowGuides: readonly PatternGuide[];
  readonly regions: readonly PatternRegion[];
  readonly warnings: readonly PatternWarning[];
  readonly counts: readonly AreaCount[];
};

// One area being drawn: where its points, guides, regions and warnings go.
type Canvas = {
  readonly result: Mutable<PatternRows>;
  readonly area: PatternRowArea;
  readonly item: PatternRowLayout;
  readonly entries: readonly RowComponent[];
  readonly count: Tally;
};

// The counts of the area being drawn, as they grow.
type Tally = Omit<Mutable<AreaCount>, 'components'> & { readonly components: Mutable<CropCount>[] };

// A spacing measured in a row, and the crops it is measured between.
type SpacingCheck = {
  readonly kind: PatternWarning['kind'];
  readonly actualCm: number;
  readonly rowIndex: number;
  readonly ids: readonly string[];
};

/**
 * Draws row areas that passed their checks, each with its layout, leaving out the positions
 * not in the ground.
 */
export function drawPatternRows(areas: readonly PatternRowArea[], layouts: readonly PatternRowLayout[]): PatternRows {
  const result: Mutable<PatternRows> = { points: [], rowGuides: [], regions: [], warnings: [], counts: [] };
  for (const [index, area] of areas.entries()) drawArea(result, area, layouts[index]);
  return withoutUnplanted(result, areas);
}

function drawArea(result: Mutable<PatternRows>, area: PatternRowArea, item: PatternRowLayout): void {
  const entries = patternComponents(area.pattern);
  const count: Tally = {
    areaId: area.id,
    plants: 0,
    rows: item.rows,
    components: entries.map((entry) => ({ componentId: entry.id, crop: entry.crop, plants: 0 })),
  };
  result.counts.push(count);
  const canvas = { result, area, item, entries, count };
  if (area.pattern.kind === 'in-row' && item.inRowBand) {
    for (let rowIndex = 0; rowIndex < item.rows; rowIndex++)
      drawInRowRow(canvas, item.inRowBand, area.pattern.sequence, rowIndex);
    return;
  }
  for (let rowIndex = 0; rowIndex < item.rows; rowIndex++) drawBandRow(canvas, rowIndex);
  if (area.pattern.kind !== 'alternating') {
    const across = areaAcross(item);
    for (const band of item.bands) addRegion(canvas, band, across);
  }
}

// One row of an in-row pattern: the crops take turns along the row, in the sequence's order.
function drawInRowRow(canvas: Canvas, band: Band, sequence: InRowSequence, rowIndex: number): void {
  const { item, entries } = canvas;
  const across = item.rowPosition(rowIndex);
  const edges = rowEdges(item, rowIndex);
  for (let column = 0; column < band.count; column++) {
    const componentIndex = inRowComponentIndex(sequence, rowIndex, column, entries.length);
    const entry = entries[componentIndex];
    const along = band.start + column * band.step,
      point = framePoint(item.frame, along, across);
    addPoint(canvas, { ...point, rowIndex, entry, positionId: plantPositionId(rowIndex, componentIndex, column) });
    addRegion(
      canvas,
      {
        ...band,
        entry,
        intervalStart: column ? along - band.step / 2 : band.intervalStart,
        intervalEnd: column + 1 < band.count ? along + band.step / 2 : band.intervalEnd,
      },
      edges,
    );
    if (column + 1 < band.count) {
      const next = entries[inRowComponentIndex(sequence, rowIndex, column + 1, entries.length)];
      addGuide(canvas, {
        rowIndex,
        entry,
        from: point,
        to: framePoint(item.frame, along + band.step, across),
      });
      addWarning(canvas, { kind: 'transition-spacing', actualCm: band.step, rowIndex, ids: [entry.id, next.id] }, [
        entry.crop.plantSpacingCm,
        next.crop.plantSpacingCm,
      ]);
    }
  }
  if (rowIndex + 1 < item.rows) addRowSpacing(canvas, rowIndex, entries);
}

// One row of a single or alternating pattern: each band is one crop at its own spacing.
function drawBandRow(canvas: Canvas, rowIndex: number): void {
  const { area, item, entries } = canvas;
  const alternating = area.pattern.kind === 'alternating';
  const selectedBands = alternating ? [item.bands[rowIndex % entries.length]] : item.bands;
  for (const band of selectedBands) {
    drawBand(canvas, band, rowIndex);
    if (alternating) addRegion(canvas, band, rowEdges(item, rowIndex));
  }
  if (rowIndex + 1 < item.rows) {
    const adjacent = alternating
      ? [entries[rowIndex % entries.length], entries[(rowIndex + 1) % entries.length]]
      : entries;
    addRowSpacing(canvas, rowIndex, adjacent);
  }
}

function drawBand(canvas: Canvas, band: Band, rowIndex: number): void {
  const { item, entries } = canvas;
  const across = item.rowPosition(rowIndex);
  const componentIndex = entries.findIndex(({ id }) => id === band.entry.id);
  for (let column = 0; column < band.count; column++)
    addPoint(canvas, {
      ...framePoint(item.frame, band.start + column * band.step, across),
      rowIndex,
      entry: band.entry,
      positionId: plantPositionId(rowIndex, componentIndex, column),
    });
  if (band.count)
    addGuide(canvas, {
      rowIndex,
      entry: band.entry,
      from: framePoint(item.frame, band.start, across),
      to: framePoint(item.frame, band.end, across),
    });
  if (band.count > 1)
    addWarning(canvas, { kind: 'plant-spacing', actualCm: band.step, rowIndex, ids: [band.entry.id] }, [
      band.entry.crop.plantSpacingCm,
    ]);
}

// The gap from this row to the next, against the widest row spacing of the crops in either.
function addRowSpacing(canvas: Canvas, rowIndex: number, adjacent: readonly RowComponent[]): void {
  const { item } = canvas;
  addWarning(
    canvas,
    {
      kind: 'row-spacing',
      actualCm: item.rowPosition(rowIndex + 1) - item.rowPosition(rowIndex),
      rowIndex,
      ids: adjacent.map((entry) => entry.id),
    },
    adjacent.map((entry) => entry.crop.rowSpacingCm),
  );
}

// The whole area across the rows.
function areaAcross({ frame }: PatternRowLayout): Stretch {
  return { start: frame.acrossOrigin, end: frame.acrossOrigin + frame.acrossSize };
}

// The ground across one row: halfway to each neighbouring row, or to the area's edge.
function rowEdges(item: PatternRowLayout, rowIndex: number): Stretch {
  const across = item.rowPosition(rowIndex);
  const whole = areaAcross(item);
  return {
    start: rowIndex ? (item.rowPosition(rowIndex - 1) + across) / 2 : whole.start,
    end: rowIndex + 1 < item.rows ? (across + item.rowPosition(rowIndex + 1)) / 2 : whole.end,
  };
}

function addPoint(
  { result, area, count }: Canvas,
  point: PointCm & { rowIndex: number; entry: RowComponent; positionId: string },
): void {
  const { xCm, yCm, rowIndex, entry, positionId } = point;
  result.points.push({ xCm, yCm, areaId: area.id, rowIndex, componentId: entry.id, crop: entry.crop, positionId });
  count.plants++;
  const component = count.components.find(({ componentId }) => componentId === entry.id);
  if (component) component.plants++;
}

function addGuide(
  { result, area }: Canvas,
  { rowIndex, entry, from, to }: { rowIndex: number; entry: RowComponent; from: PointCm; to: PointCm },
): void {
  result.rowGuides.push({
    areaId: area.id,
    rowIndex,
    componentId: entry.id,
    crop: entry.crop,
    x1Cm: from.xCm,
    y1Cm: from.yCm,
    x2Cm: to.xCm,
    y2Cm: to.yCm,
  });
}

function addRegion({ result, area, item }: Canvas, band: Band, across: Stretch): void {
  const origin = framePoint(item.frame, band.intervalStart, across.start);
  const alongCm = band.intervalEnd - band.intervalStart,
    acrossCm = across.end - across.start;
  result.regions.push({
    ...origin,
    widthCm: item.frame.alongWidth ? alongCm : acrossCm,
    lengthCm: item.frame.alongWidth ? acrossCm : alongCm,
    areaId: area.id,
    componentId: band.entry.id,
    crop: band.entry.crop,
  });
}

function addWarning(
  { result, area }: Canvas,
  { kind, actualCm, rowIndex, ids }: SpacingCheck,
  references: readonly (number | null)[],
): void {
  // A missing member makes the pair's recommendation unknown.
  const known = references.filter((reference) => reference !== null);
  if (known.length < references.length) return;
  const recommendedCm = Math.max(...known);
  if (actualCm < recommendedCm)
    result.warnings.push({ areaId: area.id, rowIndex, componentIds: ids, kind, actualCm, recommendedCm });
}
