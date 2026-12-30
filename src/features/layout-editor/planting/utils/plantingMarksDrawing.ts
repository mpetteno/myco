/*
 * Draws the plants of a bed or an area on a canvas: a dashed guide along each row when rows
 * are shown, a dot for each plant in its crop's colour, a faint ring at each place without one,
 * a small cross for a dead plant, a faded dot in a ring for one at the end of its cycle, and a
 * halo around the chosen positions, plants or empty places. A plain function, apart from the Konva shape that calls it, so a test runs it on
 * a context that records every call.
 */

import type { Context } from 'konva/lib/Context';

import type { CropColorIdentity } from '@/domain/layout/cropColors';
import type { PatternPoint } from '@/domain/layout/planPreviewRows';
import type { PickedPositions } from '@/features/layout-editor/planting/utils/plantSelection';
import { canvasPalette } from '@/shared/theme/canvasPalette';

/** A plant to draw: where it stands, in its row and area, and its crop. */
export type MarkedPlant = Pick<PatternPoint, 'xCm' | 'yCm' | 'areaId' | 'rowIndex' | 'positionId' | 'state'> & {
  readonly componentId?: string;
  readonly crop: CropColorIdentity;
};

/** A row guide to draw, from one end to the other, in its crop's colour unless it is warned. */
export type MarkedRow = {
  readonly x1Cm: number;
  readonly y1Cm: number;
  readonly x2Cm: number;
  readonly y2Cm: number;
  readonly crop: CropColorIdentity;
  readonly warning?: boolean;
};

/** The plants to draw, in centimetres, as a plan's preview has them. */
export type MarkedPlants = {
  readonly points: readonly MarkedPlant[];
  /** The places without a plant of areas that have some. */
  readonly emptyPlaces?: readonly MarkedPlant[];
  /** The row guides to draw. Without them, one runs from the first plant of each row to its last. */
  readonly rowGuides?: readonly MarkedRow[];
};

/** The plants to draw, and how the drawing is scaled and coloured. */
export type PlantingMarksDrawing = {
  readonly dark: boolean;
  readonly plants: MarkedPlants;
  readonly pixelsPerCm: number;
  /** The colour of each crop; a crop with none takes the first plant colour of the palette. */
  readonly cropColor: (crop: CropColorIdentity) => string | undefined;
  readonly showRows?: boolean;
  /** The positions picked in each area. */
  readonly picked?: PickedPositions;
};

const PLANT_RADIUS_PX = 2.5;
const EMPTY_LINE_PX = 1;
const EMPTY_EDGE_PX = 2.5;
const EMPTY_OPACITY = 0.6;
const CHOSEN_RADIUS_PX = 7;
const FINISHED_RADIUS_PX = 3.5;
const FINISHED_OPACITY = 0.4;
const DEAD_ARM_PX = 3.5;
const DEAD_LINE_PX = 1.5;
const DEAD_EDGE_PX = 3.5;

export function drawPlantingMarks(context: Context, marks: PlantingMarksDrawing): void {
  if (marks.showRows) drawRowGuides(context, marks);
  if (marks.plants.emptyPlaces?.length) drawEmptyPlaces(context, marks, marks.plants.emptyPlaces);
  drawPlants(context, marks);
  if (marks.picked?.size) drawChosen(context, marks, marks.picked);
}

function drawRowGuides(context: Context, marks: PlantingMarksDrawing): void {
  const { pixelsPerCm, dark } = marks;
  const { points, rowGuides } = marks.plants;
  context.lineWidth = 1 / pixelsPerCm;
  context.setLineDash([3 / pixelsPerCm, 3 / pixelsPerCm]);
  for (const guide of rowGuides ?? guidesThroughRows(points)) {
    context.beginPath();
    context.moveTo(guide.x1Cm, guide.y1Cm);
    context.lineTo(guide.x2Cm, guide.y2Cm);
    context.strokeStyle = guide.warning ? canvasPalette(dark).warning : markColor(marks, guide.crop);
    context.stroke();
  }
  context.setLineDash([]);
}

// A guide from the first plant of each row to its last, one row for each crop of a mixed row.
function guidesThroughRows(points: readonly MarkedPlant[]): MarkedRow[] {
  const rows = new Map<string, { first: MarkedPlant; last: MarkedPlant }>();
  for (const point of points) {
    const key = `${point.areaId}:${point.rowIndex}:${point.componentId ?? ''}`;
    const row = rows.get(key);
    if (row) row.last = point;
    else rows.set(key, { first: point, last: point });
  }
  return [...rows.values()].map(({ first, last }) => ({
    crop: first.crop,
    x1Cm: first.xCm,
    y1Cm: first.yCm,
    x2Cm: last.xCm,
    y2Cm: last.yCm,
  }));
}

// The plants of one colour are one path, so each colour is filled once.
function drawPlants(context: Context, marks: PlantingMarksDrawing): void {
  const { points } = marks.plants;
  const spent = points.some((point) => point.state);
  for (const [color, group] of byColor(marks, spent ? points.filter((point) => !point.state) : points)) {
    tracePlants(context, group, PLANT_RADIUS_PX / marks.pixelsPerCm);
    context.fillStyle = color;
    context.fill();
  }
  if (!spent) return;
  drawFinished(
    context,
    marks,
    points.filter((point) => point.state === 'finished'),
  );
  drawDead(
    context,
    marks,
    points.filter((point) => point.state === 'dead'),
  );
}

// A plant at the end of its cycle: its dot faded, inside a ring of its colour.
function drawFinished(context: Context, marks: PlantingMarksDrawing, plants: readonly MarkedPlant[]): void {
  for (const [color, group] of byColor(marks, plants)) {
    tracePlants(context, group, FINISHED_RADIUS_PX / marks.pixelsPerCm);
    context.save();
    context.globalAlpha = FINISHED_OPACITY;
    context.fillStyle = color;
    context.fill();
    context.restore();
    context.strokeStyle = color;
    context.lineWidth = EMPTY_LINE_PX / marks.pixelsPerCm;
    context.stroke();
  }
}

// A dead plant: a small cross in its colour, edged in the colour of the labels to be seen on any mulch.
function drawDead(context: Context, marks: PlantingMarksDrawing, plants: readonly MarkedPlant[]): void {
  const { pixelsPerCm, dark } = marks;
  const arm = DEAD_ARM_PX / pixelsPerCm;
  for (const [color, group] of byColor(marks, plants)) {
    context.beginPath();
    for (const { xCm, yCm } of group) {
      context.moveTo(xCm - arm, yCm - arm);
      context.lineTo(xCm + arm, yCm + arm);
      context.moveTo(xCm + arm, yCm - arm);
      context.lineTo(xCm - arm, yCm + arm);
    }
    context.strokeStyle = canvasPalette(dark).label;
    context.lineWidth = DEAD_EDGE_PX / pixelsPerCm;
    context.stroke();
    context.strokeStyle = color;
    context.lineWidth = DEAD_LINE_PX / pixelsPerCm;
    context.stroke();
  }
}

// The size of a plant, with the ground seen through it. Edged in the colour of the labels, to be seen on any mulch.
function drawEmptyPlaces(context: Context, marks: PlantingMarksDrawing, places: readonly MarkedPlant[]): void {
  const { pixelsPerCm, dark } = marks;
  context.save();
  context.globalAlpha = EMPTY_OPACITY;
  for (const [color, group] of byColor(marks, places)) {
    tracePlants(context, group, PLANT_RADIUS_PX / pixelsPerCm);
    context.strokeStyle = canvasPalette(dark).label;
    context.lineWidth = EMPTY_EDGE_PX / pixelsPerCm;
    context.stroke();
    context.strokeStyle = color;
    context.lineWidth = EMPTY_LINE_PX / pixelsPerCm;
    context.stroke();
  }
  context.restore();
}

function byColor(marks: PlantingMarksDrawing, plants: readonly MarkedPlant[]): Map<string, MarkedPlant[]> {
  const groups = new Map<string, MarkedPlant[]>();
  for (const plant of plants) {
    const color = markColor(marks, plant.crop);
    const group = groups.get(color) ?? [];
    group.push(plant);
    groups.set(color, group);
  }
  return groups;
}

function tracePlants(context: Context, plants: readonly MarkedPlant[], radiusCm: number): void {
  context.beginPath();
  for (const { xCm, yCm } of plants) {
    context.moveTo(xCm + radiusCm, yCm);
    context.arc(xCm, yCm, radiusCm, 0, Math.PI * 2);
  }
}

function drawChosen(
  context: Context,
  { plants, pixelsPerCm, dark }: PlantingMarksDrawing,
  picked: PickedPositions,
): void {
  const radius = CHOSEN_RADIUS_PX / pixelsPerCm;
  context.beginPath();
  for (const point of [...plants.points, ...(plants.emptyPlaces ?? [])]) {
    if (!picked.get(point.areaId)?.has(point.positionId)) continue;
    context.moveTo(point.xCm + radius, point.yCm);
    context.arc(point.xCm, point.yCm, radius, 0, Math.PI * 2);
  }
  context.strokeStyle = canvasPalette(dark).chosenPlantHalo;
  context.lineWidth = 5 / pixelsPerCm;
  context.stroke();
  context.strokeStyle = canvasPalette(dark).chosenPlant;
  context.lineWidth = 2.5 / pixelsPerCm;
  context.stroke();
}

// A mark's colour: its crop's, or the palette's first plant colour for a crop with none.
function markColor({ cropColor, dark }: PlantingMarksDrawing, crop: CropColorIdentity): string {
  return cropColor(crop) ?? canvasPalette(dark).plants[0];
}
