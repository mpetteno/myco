/*
 * Draws the plants of a bed or an area on a canvas: a dashed guide along each row when rows
 * are shown, a dot for each plant in its crop's colour, and a halo around the chosen
 * positions. A plain function, apart from the Konva shape that calls it, so a test runs it on
 * a context that records every call.
 */

import type { Context } from 'konva/lib/Context';

import type { CropColorIdentity } from '@/domain/layout/cropColors';
import type { PatternPoint } from '@/domain/layout/planPreviewRows';
import { canvasPalette } from '@/shared/theme/canvasPalette';

/** A plant to draw: where it stands, in its row and area, and its crop. */
export type MarkedPlant = Pick<PatternPoint, 'xCm' | 'yCm' | 'areaId' | 'rowIndex' | 'positionId'> & {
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

/** The plants to draw, in centimetres, and how the drawing is scaled and coloured. */
export type PlantingMarksDrawing = {
  readonly dark: boolean;
  readonly points: readonly MarkedPlant[];
  readonly pixelsPerCm: number;
  /** The colour of each crop; a crop with none takes the first plant colour of the palette. */
  readonly cropColor: (crop: CropColorIdentity) => string | undefined;
  readonly showRows?: boolean;
  /** The row guides to draw. Without them, one runs from the first plant of each row to its last. */
  readonly rowGuides?: readonly MarkedRow[];
  readonly selection?: { readonly areaId: string; readonly positions: ReadonlySet<string> };
};

const PLANT_RADIUS_PX = 2.5;
const CHOSEN_RADIUS_PX = 7;

export function drawPlantingMarks(context: Context, marks: PlantingMarksDrawing): void {
  if (marks.showRows) drawRowGuides(context, marks);
  drawPlants(context, marks);
  if (marks.selection?.positions.size) drawChosen(context, marks, marks.selection);
}

function drawRowGuides(context: Context, marks: PlantingMarksDrawing): void {
  const { points, pixelsPerCm, rowGuides, dark } = marks;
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
  const { points, pixelsPerCm } = marks;
  const radiusCm = PLANT_RADIUS_PX / pixelsPerCm;
  const groups = new Map<string, MarkedPlant[]>();
  for (const point of points) {
    const color = markColor(marks, point.crop);
    const group = groups.get(color) ?? [];
    group.push(point);
    groups.set(color, group);
  }
  for (const [color, group] of groups) {
    context.beginPath();
    for (const point of group) {
      context.moveTo(point.xCm + radiusCm, point.yCm);
      context.arc(point.xCm, point.yCm, radiusCm, 0, Math.PI * 2);
    }
    context.fillStyle = color;
    context.fill();
  }
}

function drawChosen(
  context: Context,
  { points, pixelsPerCm, dark }: PlantingMarksDrawing,
  selection: NonNullable<PlantingMarksDrawing['selection']>,
): void {
  const radius = CHOSEN_RADIUS_PX / pixelsPerCm;
  context.beginPath();
  for (const point of points) {
    if (point.areaId !== selection.areaId || !selection.positions.has(point.positionId)) continue;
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
