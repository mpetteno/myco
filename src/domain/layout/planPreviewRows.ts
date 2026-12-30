/*
 * The plants of a plan's rows: every point, row guide, crop region and spacing warning,
 * built from the row layouts of rows that passed their checks. planPreview.ts is the one
 * entry point that checks them and calls it. See docs/areas.md.
 */

import type { Mutable } from '@/shared/types/mutable';

import type { PatternRowArea, SpentPlant } from './areaPlan';
import type { Stretch } from './balancedAreaLayout';
import type { CropSnapshot } from './cropSnapshot';
import { framePoint } from './geometry';
import type { PointCm, RectCm } from './geometry';
import type { Band, PatternRowLayout } from './patternLayout';
import { plantedOnly } from './planPreviewPlanted';
import { inRowComponentIndex, patternComponents, plantPositionId, sameCropRows } from './rowPattern';
import type { InRowSequence, RowComponent } from './rowPattern';
import type { SpentCount } from './spentPlants';

export type PatternPoint = {
  readonly xCm: number;
  readonly yCm: number;
  readonly areaId: string;
  readonly rowIndex: number;
  readonly componentId: string;
  readonly crop: CropSnapshot;
  readonly positionId: string;
  /** What became of a plant that still stands; a living plant has none. */
  readonly state?: SpentPlant;
};

export type PatternGuide = {
  readonly areaId: string;
  readonly rowIndex: number;
  readonly componentId: string;
  readonly crop: CropSnapshot;
  readonly x1Cm: number;
  readonly y1Cm: number;
  readonly x2Cm: number;
  readonly y2Cm: number;
};

// The distances of a pattern a warning can be about.
const spacingKinds = ['row-spacing', 'plant-spacing', 'transition-spacing'] as const;

export type PatternWarning = {
  readonly areaId: string;
  readonly rowIndex: number;
  /** For a row gap, the row it is measured to: the next one with the same crop. */
  readonly toRowIndex?: number;
  readonly componentIds: readonly string[];
  readonly kind: (typeof spacingKinds)[number];
  readonly actualCm: number;
  readonly recommendedCm: number;
};

export type PatternRegion = RectCm & {
  readonly areaId: string;
  readonly componentId: string;
  readonly crop: CropSnapshot;
};

/** The living plants of one crop of a row pattern, and those that stand spent. */
export type CropCount = SpentCount & {
  readonly componentId: string;
  readonly crop: CropSnapshot;
  readonly plants: number;
};

/** The living plants and the rows of one row area, its plants by crop, and those that stand spent. */
export type AreaCount = SpentCount & {
  readonly areaId: string;
  readonly plants: number;
  readonly rows: number;
  readonly components: readonly CropCount[];
};

/**
 * What the rows draw, each item with its area's id, and the counts of each area in the rows' order.
 * The empty places are those of an area with some plants in the ground: waiting for a plant, or cleared.
 */
export type PatternRows = {
  readonly points: readonly PatternPoint[];
  readonly emptyPlaces: readonly PatternPoint[];
  readonly rowGuides: readonly PatternGuide[];
  readonly regions: readonly PatternRegion[];
  readonly warnings: readonly PatternWarning[];
  readonly counts: readonly AreaCount[];
};

// One area being drawn: where its points, guides, regions and warnings go.
type AreaDrawing = {
  readonly result: Mutable<PatternRows>;
  readonly area: PatternRowArea;
  readonly layout: PatternRowLayout;
  readonly components: readonly RowComponent[];
  readonly count: Tally;
};

// The counts of the area being drawn, as they grow.
type Tally = Omit<Mutable<AreaCount>, 'components'> & { readonly components: Mutable<CropCount>[] };

// A spacing measured in a row, and the crops it is measured between.
type SpacingCheck = {
  readonly kind: PatternWarning['kind'];
  readonly actualCm: number;
  readonly rowIndex: number;
  readonly toRowIndex?: number;
  readonly ids: readonly string[];
};

/**
 * Draws row areas that passed their checks, each with its layout, leaving out the positions
 * not in the ground.
 */
export function drawPatternRows(areas: readonly PatternRowArea[], layouts: readonly PatternRowLayout[]): PatternRows {
  const result: Mutable<PatternRows> = {
    points: [],
    emptyPlaces: [],
    rowGuides: [],
    regions: [],
    warnings: [],
    counts: [],
  };
  for (const [index, area] of areas.entries()) drawArea(result, area, layouts[index]);
  return plantedOnly(result, areas);
}

function drawArea(result: Mutable<PatternRows>, area: PatternRowArea, layout: PatternRowLayout): void {
  const components = patternComponents(area.pattern);
  const count: Tally = {
    areaId: area.id,
    plants: 0,
    rows: layout.rows,
    components: components.map((component) => ({ componentId: component.id, crop: component.crop, plants: 0 })),
  };
  result.counts.push(count);
  const drawing = { result, area, layout, components, count };
  if (area.pattern.kind === 'in-row' && layout.inRowBand) {
    for (let rowIndex = 0; rowIndex < layout.rows; rowIndex++)
      drawInRowRow(drawing, layout.rowBand(layout.inRowBand, rowIndex), area.pattern.sequence, rowIndex);
    return;
  }
  for (let rowIndex = 0; rowIndex < layout.rows; rowIndex++) drawBandRow(drawing, rowIndex);
  if (area.pattern.kind !== 'alternating') {
    const across = areaAcross(layout);
    for (const band of layout.bands) addRegion(drawing, band, across);
  }
}

// One row of an in-row pattern: the crops take turns along the row, in the sequence's order.
function drawInRowRow(drawing: AreaDrawing, band: Band, sequence: InRowSequence, rowIndex: number): void {
  const { layout, components } = drawing;
  const across = layout.rowPositionCm(rowIndex);
  const edges = rowEdges(layout, rowIndex);
  for (let column = 0; column < band.count; column++) {
    const componentIndex = inRowComponentIndex(sequence, rowIndex, column, components.length);
    const component = components[componentIndex];
    const along = band.positionCm(column),
      point = framePoint(layout.frame, along, across);
    addPoint(drawing, { ...point, rowIndex, component, positionId: plantPositionId(rowIndex, componentIndex, column) });
    addRegion(
      drawing,
      {
        ...band,
        component,
        rowStartCm: column ? (band.positionCm(column - 1) + along) / 2 : band.rowStartCm,
        rowEndCm: column + 1 < band.count ? (along + band.positionCm(column + 1)) / 2 : band.rowEndCm,
      },
      edges,
    );
    if (column + 1 < band.count) {
      const nextAlong = band.positionCm(column + 1);
      const next = components[inRowComponentIndex(sequence, rowIndex, column + 1, components.length)];
      addGuide(drawing, {
        rowIndex,
        component,
        from: point,
        to: framePoint(layout.frame, nextAlong, across),
      });
      addWarning(
        drawing,
        { kind: 'transition-spacing', actualCm: nextAlong - along, rowIndex, ids: [component.id, next.id] },
        [component.crop.plantSpacingCm, next.crop.plantSpacingCm],
      );
    }
  }
  addRowSpacing(drawing, rowIndex);
}

// One row of a single or alternating pattern: each band is one crop at its own spacing.
function drawBandRow(drawing: AreaDrawing, rowIndex: number): void {
  const { area, layout, components } = drawing;
  const alternating = area.pattern.kind === 'alternating';
  const selectedBands = alternating ? [layout.bands[rowIndex % components.length]] : layout.bands;
  for (const whole of selectedBands) {
    const band = layout.rowBand(whole, rowIndex);
    drawBand(drawing, band, rowIndex);
    if (alternating) addRegion(drawing, band, rowEdges(layout, rowIndex));
  }
  addRowSpacing(drawing, rowIndex);
}

function drawBand(drawing: AreaDrawing, band: Band, rowIndex: number): void {
  const { layout, components } = drawing;
  const across = layout.rowPositionCm(rowIndex);
  const componentIndex = components.findIndex(({ id }) => id === band.component.id);
  for (let column = 0; column < band.count; column++)
    addPoint(drawing, {
      ...framePoint(layout.frame, band.positionCm(column), across),
      rowIndex,
      component: band.component,
      positionId: plantPositionId(rowIndex, componentIndex, column),
    });
  if (band.count)
    addGuide(drawing, {
      rowIndex,
      component: band.component,
      from: framePoint(layout.frame, band.positionCm(0), across),
      to: framePoint(layout.frame, band.positionCm(band.count - 1), across),
    });
  if (band.count > 1)
    addWarning(drawing, { kind: 'plant-spacing', actualCm: band.stepCm, rowIndex, ids: [band.component.id] }, [
      band.component.crop.plantSpacingCm,
    ]);
}

// The gap from this row to the next one with the same crop, against the widest row spacing of the crops in either.
function addRowSpacing(drawing: AreaDrawing, rowIndex: number): void {
  const { area, layout, components } = drawing;
  let next = rowIndex + 1;
  while (next < layout.rows && !sameCropRows(area.pattern, rowIndex, next)) next++;
  if (next >= layout.rows) return;
  const measured =
    area.pattern.kind === 'alternating'
      ? [components[rowIndex % components.length], components[next % components.length]]
      : components;
  addWarning(
    drawing,
    {
      kind: 'row-spacing',
      actualCm: layout.rowPositionCm(next) - layout.rowPositionCm(rowIndex),
      rowIndex,
      toRowIndex: next,
      ids: [...new Set(measured.map((component) => component.id))],
    },
    measured.map((component) => component.crop.rowSpacingCm),
  );
}

// The whole area across the rows.
function areaAcross({ frame }: PatternRowLayout): Stretch {
  return { startCm: frame.acrossOriginCm, endCm: frame.acrossOriginCm + frame.acrossSizeCm };
}

// The ground across one row: halfway to each neighbouring row, or to the area's edge.
function rowEdges(layout: PatternRowLayout, rowIndex: number): Stretch {
  const across = layout.rowPositionCm(rowIndex);
  const whole = areaAcross(layout);
  return {
    startCm: rowIndex ? (layout.rowPositionCm(rowIndex - 1) + across) / 2 : whole.startCm,
    endCm: rowIndex + 1 < layout.rows ? (across + layout.rowPositionCm(rowIndex + 1)) / 2 : whole.endCm,
  };
}

function addPoint(
  { result, area, count }: AreaDrawing,
  point: PointCm & { rowIndex: number; component: RowComponent; positionId: string },
): void {
  const { xCm, yCm, rowIndex, component, positionId } = point;
  result.points.push({
    xCm,
    yCm,
    areaId: area.id,
    rowIndex,
    componentId: component.id,
    crop: component.crop,
    positionId,
  });
  count.plants++;
  const counted = count.components.find(({ componentId }) => componentId === component.id);
  if (counted) counted.plants++;
}

function addGuide(
  { result, area }: AreaDrawing,
  { rowIndex, component, from, to }: { rowIndex: number; component: RowComponent; from: PointCm; to: PointCm },
): void {
  result.rowGuides.push({
    areaId: area.id,
    rowIndex,
    componentId: component.id,
    crop: component.crop,
    x1Cm: from.xCm,
    y1Cm: from.yCm,
    x2Cm: to.xCm,
    y2Cm: to.yCm,
  });
}

function addRegion({ result, area, layout }: AreaDrawing, band: Band, across: Stretch): void {
  const origin = framePoint(layout.frame, band.rowStartCm, across.startCm);
  const alongCm = band.rowEndCm - band.rowStartCm,
    acrossCm = across.endCm - across.startCm;
  result.regions.push({
    ...origin,
    widthCm: layout.frame.alongWidth ? alongCm : acrossCm,
    lengthCm: layout.frame.alongWidth ? acrossCm : alongCm,
    areaId: area.id,
    componentId: band.component.id,
    crop: band.component.crop,
  });
}

function addWarning(
  { result, area }: AreaDrawing,
  { kind, actualCm, rowIndex, toRowIndex, ids }: SpacingCheck,
  references: readonly (number | null)[],
): void {
  // A missing member makes the pair's recommendation unknown.
  const known = references.filter((reference) => reference !== null);
  if (known.length < references.length) return;
  const recommendedCm = Math.max(...known);
  if (actualCm < recommendedCm)
    result.warnings.push({
      areaId: area.id,
      rowIndex,
      ...(toRowIndex === undefined ? {} : { toRowIndex }),
      componentIds: ids,
      kind,
      actualCm,
      recommendedCm,
    });
}
