/*
 * The plants of a plan's rows: every point, row guide, crop region and spacing warning,
 * built from the row layouts of a plan that passed its checks. See docs/areas.md.
 */

import { english } from '@/shared/i18n/i18n';
import type { Translator } from '@/shared/i18n/i18n';
import type { Mutable } from '@/shared/types/mutable';

import type { PatternRowArea } from './areaPlan';
import { checkAreaPlan } from './areaPlanValidation';
import type { BedBounds } from './bed';
import type { GardenDimensions } from './garden';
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
  readonly plant: PlantSnapshot;
  readonly positionId: string;
};

export type PatternGuide = {
  readonly areaId: string;
  readonly rowIndex: number;
  readonly componentId: string;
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
  readonly plant: PlantSnapshot;
};

export type PatternPreview = {
  readonly points: readonly PatternPoint[];
  readonly rowGuides: readonly PatternGuide[];
  readonly regions: readonly PatternRegion[];
  readonly warnings: readonly PatternWarning[];
  readonly counts: readonly {
    readonly areaId: string;
    readonly plants: number;
    readonly rows: number;
    readonly components: readonly {
      readonly componentId: string;
      readonly plant: PlantSnapshot;
      readonly plants: number;
    }[];
  }[];
  readonly error: string | null;
};

type AreaCount = {
  areaId: string;
  plants: number;
  rows: number;
  components: { componentId: string; plant: PlantSnapshot; plants: number }[];
};

// One area being drawn: where its points, guides, regions and warnings go.
type Canvas = {
  readonly result: Mutable<PatternPreview>;
  readonly area: PatternRowArea;
  readonly item: PatternRowLayout;
  readonly entries: readonly RowComponent[];
  readonly count: AreaCount;
};

// A spacing measured in a row, and the crops it is measured between.
type SpacingCheck = {
  readonly kind: PatternWarning['kind'];
  readonly actualCm: number;
  readonly rowIndex: number;
  readonly ids: readonly string[];
};

type Coordinates = { readonly xCm: number; readonly yCm: number };

/** Draws the rows of a plan. A plan that cannot be saved has no plants, only the reason. */
export function previewAreaPlan(value: unknown, bed: GardenDimensions, t: Translator = english): PatternPreview {
  const checked = checkAreaPlan(value, bed, t);
  const result: Mutable<PatternPreview> = {
    points: [],
    rowGuides: [],
    regions: [],
    warnings: [],
    counts: [],
    error: checked.error,
  };
  if (checked.error !== null) return result;
  const { rows: areas, layouts } = checked;
  for (const [index, area] of areas.entries()) drawArea(result, area, layouts[index]);
  return withoutUnplanted(result, areas);
}

function drawArea(result: Mutable<PatternPreview>, area: PatternRowArea, item: PatternRowLayout): void {
  const entries = patternComponents(area.pattern);
  const count: AreaCount = {
    areaId: area.id,
    plants: 0,
    rows: item.rows,
    components: entries.map((entry) => ({ componentId: entry.id, plant: entry.plant, plants: 0 })),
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
    const across = areaAcross(item, area);
    for (const band of item.bands) addRegion(canvas, band, across);
  }
}

// One row of an in-row pattern: the crops take turns along the row, in the sequence's order.
function drawInRowRow(canvas: Canvas, band: Band, sequence: InRowSequence, rowIndex: number): void {
  const { item, entries } = canvas;
  const across = item.rowPosition(rowIndex);
  const edges = rowEdges(item, canvas.area, rowIndex);
  for (let column = 0; column < band.count; column++) {
    const componentIndex = inRowComponentIndex(sequence, rowIndex, column, entries.length);
    const entry = entries[componentIndex];
    const along = band.start + column * band.step,
      point = coords(item, along, across);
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
      addGuide(canvas, { rowIndex, componentId: entry.id, from: point, to: coords(item, along + band.step, across) });
      addWarning(canvas, { kind: 'transition-spacing', actualCm: band.step, rowIndex, ids: [entry.id, next.id] }, [
        entry.plant.plantSpacingCm,
        next.plant.plantSpacingCm,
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
    if (alternating) addRegion(canvas, band, rowEdges(item, area, rowIndex));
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
      ...coords(item, band.start + column * band.step, across),
      rowIndex,
      entry: band.entry,
      positionId: plantPositionId(rowIndex, componentIndex, column),
    });
  if (band.count)
    addGuide(canvas, {
      rowIndex,
      componentId: band.entry.id,
      from: coords(item, band.start, across),
      to: coords(item, band.end, across),
    });
  if (band.count > 1)
    addWarning(canvas, { kind: 'plant-spacing', actualCm: band.step, rowIndex, ids: [band.entry.id] }, [
      band.entry.plant.plantSpacingCm,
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
    adjacent.map((entry) => entry.plant.rowSpacingCm),
  );
}

// A position along and across the rows, in bed coordinates.
function coords(item: PatternRowLayout, along: number, across: number): { xCm: number; yCm: number } {
  return item.alongWidth ? { xCm: along, yCm: across } : { xCm: across, yCm: along };
}

// The whole area across the rows.
function areaAcross(item: PatternRowLayout, area: PatternRowArea): { start: number; end: number } {
  return item.alongWidth
    ? { start: area.yCm, end: area.yCm + area.lengthCm }
    : { start: area.xCm, end: area.xCm + area.widthCm };
}

// The ground across one row: halfway to each neighbouring row, or to the area's edge.
function rowEdges(item: PatternRowLayout, area: PatternRowArea, rowIndex: number): { start: number; end: number } {
  const across = item.rowPosition(rowIndex);
  const whole = areaAcross(item, area);
  return {
    start: rowIndex ? (item.rowPosition(rowIndex - 1) + across) / 2 : whole.start,
    end: rowIndex + 1 < item.rows ? (across + item.rowPosition(rowIndex + 1)) / 2 : whole.end,
  };
}

function addPoint(
  { result, area, count }: Canvas,
  point: { xCm: number; yCm: number; rowIndex: number; entry: RowComponent; positionId: string },
): void {
  const { xCm, yCm, rowIndex, entry, positionId } = point;
  result.points.push({ xCm, yCm, areaId: area.id, rowIndex, componentId: entry.id, plant: entry.plant, positionId });
  count.plants++;
  const component = count.components.find(({ componentId }) => componentId === entry.id);
  if (component) component.plants++;
}

function addGuide(
  { result, area }: Canvas,
  { rowIndex, componentId, from, to }: { rowIndex: number; componentId: string; from: Coordinates; to: Coordinates },
): void {
  result.rowGuides.push({
    areaId: area.id,
    rowIndex,
    componentId,
    x1Cm: from.xCm,
    y1Cm: from.yCm,
    x2Cm: to.xCm,
    y2Cm: to.yCm,
  });
}

function addRegion({ result, area, item }: Canvas, band: Band, across: { start: number; end: number }): void {
  const origin = coords(item, band.intervalStart, across.start);
  const alongCm = band.intervalEnd - band.intervalStart,
    acrossCm = across.end - across.start;
  result.regions.push({
    ...origin,
    widthCm: item.alongWidth ? alongCm : acrossCm,
    lengthCm: item.alongWidth ? acrossCm : alongCm,
    areaId: area.id,
    componentId: band.entry.id,
    plant: band.entry.plant,
  });
}

function addWarning(
  { result, area }: Canvas,
  { kind, actualCm, rowIndex, ids }: SpacingCheck,
  references: readonly (number | null)[],
): void {
  // A missing member makes the pair's recommendation unknown.
  if (references.some((reference) => reference === null)) return;
  const recommendedCm = Math.max(...(references as readonly number[]));
  if (actualCm < recommendedCm)
    result.warnings.push({ areaId: area.id, rowIndex, componentIds: ids, kind, actualCm, recommendedCm });
}
