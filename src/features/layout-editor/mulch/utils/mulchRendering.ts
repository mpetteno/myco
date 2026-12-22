/*
 * Draws the mulch of a bed on a canvas of its own, in cm: each area filled with the colour of
 * its top layer, then a circle of 5 cm radius cleared around
 * every plant. The separate canvas is what lets the clearing show soil without erasing the
 * plants or the grid. See docs/mulch.md, "Layers attached to an area".
 */

import type { PlanArea } from '@/domain/layout/areaPlan';
import type { GardenDimensions } from '@/domain/layout/garden';
import { PLANT_CLEARANCE_RADIUS_CM } from '@/domain/layout/mulchPlan';
import type { PlantPoint } from '@/domain/layout/plantingPlan';
import { mulchColors } from '@/shared/theme/canvasPalette';

/** How a mulch surface is drawn: the bed it covers and the scale. */
export type MulchSurfaceView = {
  readonly bed: GardenDimensions;
  readonly pixelsPerCm: number;
};

export function mulchColor(id: string): string {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return mulchColors[hash % mulchColors.length];
}

export function paintMulch(
  context: CanvasRenderingContext2D,
  areas: readonly PlanArea[],
  points: readonly PlantPoint[],
): void {
  for (const area of areas) {
    const layer = area.mulch.at(-1);
    if (!layer) continue;
    context.fillStyle = mulchColor(layer.material.id);
    context.fillRect(area.xCm, area.yCm, area.widthCm, area.lengthCm);
  }
  // Erase on an isolated surface: overlapping clearances form a union and
  // reveal the soil underneath without erasing plants, the grid or other beds.
  context.globalCompositeOperation = 'destination-out';
  context.beginPath();
  for (const point of points) {
    context.moveTo(point.xCm + PLANT_CLEARANCE_RADIUS_CM, point.yCm);
    context.arc(point.xCm, point.yCm, PLANT_CLEARANCE_RADIUS_CM, 0, Math.PI * 2);
  }
  context.fill();
  context.globalCompositeOperation = 'source-over';
}

export function createMulchSurface(
  areas: readonly PlanArea[],
  points: readonly PlantPoint[],
  { bed, pixelsPerCm }: MulchSurfaceView,
): HTMLCanvasElement {
  const surface = document.createElement('canvas');
  const scalePxPerCm = Math.min(
    pixelsPerCm * (window.devicePixelRatio || 1),
    4096 / Math.max(bed.widthCm, bed.lengthCm),
  );
  surface.width = Math.max(1, Math.ceil(bed.widthCm * scalePxPerCm));
  surface.height = Math.max(1, Math.ceil(bed.lengthCm * scalePxPerCm));
  const context = surface.getContext('2d');
  if (context) {
    context.scale(scalePxPerCm, scalePxPerCm);
    paintMulch(context, areas, points);
  }
  return surface;
}
