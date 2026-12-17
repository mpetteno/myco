/*
 * Draws the plants of a bed or an area on a canvas: a dashed guide along each row when rows
 * are shown, a dot for each plant in its crop's colour, and a halo around the chosen
 * positions. A plain function, apart from the Konva shape that calls it, so a test runs it on
 * a context that records every call.
 */

import type { Context } from 'konva/lib/Context';

import type { PlantRowGuide } from '@/domain/layout/plantingGeometry';
import type { PlantPoint } from '@/domain/layout/plantingPlan';
import { mixedCropColor } from '@/features/layout-editor/planting/utils/patternColors';
import { canvasPalette } from '@/shared/theme/canvasPalette';

/** The plants to draw, in centimetres, and how the drawing is scaled and coloured. */
export type PlantingMarksDrawing = {
  readonly dark: boolean;
  readonly points: readonly PlantPoint[];
  readonly pixelsPerCm: number;
  readonly showRows?: boolean;
  /** The row guides to draw. Without them, one runs from the first plant of each row to its last. */
  readonly rowGuides?: readonly PlantRowGuide[];
  readonly selection?: { readonly areaIndex: number; readonly positions: ReadonlySet<string> };
};

type Mark = { readonly cropColorIndex?: number; readonly colorKey?: string; readonly areaIndex: number };

const PLANT_RADIUS_PX = 2.5;
const CHOSEN_RADIUS_PX = 7;

export function drawPlantingMarks(context: Context, marks: PlantingMarksDrawing): void {
  if (marks.showRows) drawRowGuides(context, marks);
  drawPlants(context, marks);
  if (marks.selection?.positions.size) drawChosen(context, marks, marks.selection);
}

function drawRowGuides(context: Context, { points, pixelsPerCm, rowGuides, dark }: PlantingMarksDrawing): void {
  context.lineWidth = 1 / pixelsPerCm;
  context.setLineDash([3 / pixelsPerCm, 3 / pixelsPerCm]);
  for (const guide of rowGuides ?? guidesThroughRows(points)) {
    context.beginPath();
    context.moveTo(guide.x1Cm, guide.y1Cm);
    context.lineTo(guide.x2Cm, guide.y2Cm);
    context.strokeStyle = guide.warning ? canvasPalette(dark).warning : markColor(guide, dark);
    context.stroke();
  }
  context.setLineDash([]);
}

// A guide from the first plant of each row to its last, one row for each crop of a mixed row.
function guidesThroughRows(points: readonly PlantPoint[]): PlantRowGuide[] {
  const rows = new Map<string, { first: PlantPoint; last: PlantPoint }>();
  for (const point of points) {
    const key = `${point.areaIndex}:${point.rowIndex}:${point.componentId ?? ''}`;
    const row = rows.get(key);
    if (row) row.last = point;
    else rows.set(key, { first: point, last: point });
  }
  return [...rows.values()].map(({ first, last }) => ({
    areaIndex: first.areaIndex,
    x1Cm: first.xCm,
    y1Cm: first.yCm,
    x2Cm: last.xCm,
    y2Cm: last.yCm,
  }));
}

// The plants of one colour are one path, so each colour is filled once.
function drawPlants(context: Context, { points, pixelsPerCm, dark }: PlantingMarksDrawing): void {
  const radiusCm = PLANT_RADIUS_PX / pixelsPerCm;
  const groups = new Map<string, PlantPoint[]>();
  for (const point of points) {
    const color = markColor(point, dark);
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
    if (point.areaIndex !== selection.areaIndex || !point.positionId || !selection.positions.has(point.positionId))
      continue;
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

// A mark's colour: the mixed-crop colour it was given, else its crop's colour, else its area's.
function markColor(mark: Mark, dark: boolean): string {
  if (mark.cropColorIndex !== undefined) return mixedCropColor(mark.cropColorIndex, dark);
  if (mark.colorKey) return plantColor(mark.colorKey, dark);
  return areaColor(mark.areaIndex, dark);
}

function plantColor(key: string, dark: boolean): string {
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return areaColor(hash, dark);
}

function areaColor(index: number, dark: boolean): string {
  const colors = canvasPalette(dark).plants;
  return colors[index % colors.length];
}
