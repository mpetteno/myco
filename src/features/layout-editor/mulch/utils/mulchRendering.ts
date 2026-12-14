/*
 * Draws the mulch of a bed on a canvas of its own, in cm: each area filled with the colour of
 * its top layer, or of the layer being previewed, then a circle of 5 cm radius cleared around
 * every plant. The separate canvas is what lets the clearing show soil without erasing the
 * plants or the grid. See docs/mulch.md, "Layers attached to an area".
 */

import type { BedBounds } from '@/domain/layout/bed';
import type { GardenDimensions } from '@/domain/layout/garden';
import type { MulchLayer, BedMulchPlan, MulchArea } from '@/domain/layout/mulchPlan';
import { PLANT_CLEARANCE_RADIUS_CM } from '@/domain/layout/mulchPlan';
import type { PlantPoint } from '@/domain/layout/plantingPlan';
import { mulchColors } from '@/shared/theme/canvasPalette';

export type MulchLayerPreview = { areaId: string; layerId: string } | null;

/** How a mulch surface is drawn: the bed it covers, the scale, a layer being previewed and the part shown. */
export type MulchSurfaceView = {
  readonly bed: GardenDimensions;
  readonly pixelsPerCm: number;
  readonly preview: MulchLayerPreview;
  readonly bounds?: BedBounds;
};

export function mulchColor(id: string): string {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return mulchColors[hash % mulchColors.length];
}

export function visibleMulchLayer(area: MulchArea, preview: MulchLayerPreview): MulchLayer | undefined {
  return (
    (preview?.areaId === area.id ? area.layers.find((layer) => layer.id === preview.layerId) : undefined) ??
    area.layers.at(-1)
  );
}

export function paintMulch(
  context: CanvasRenderingContext2D,
  plan: BedMulchPlan,
  points: readonly PlantPoint[],
  preview: MulchLayerPreview,
): void {
  for (const area of plan.areas) {
    const layer = visibleMulchLayer(area, preview);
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
  plan: BedMulchPlan,
  points: readonly PlantPoint[],
  { bed, pixelsPerCm, preview, bounds = { ...bed, xCm: 0, yCm: 0 } }: MulchSurfaceView,
): HTMLCanvasElement {
  const surface = document.createElement('canvas');
  const scalePxPerCm = Math.min(
    pixelsPerCm * (window.devicePixelRatio || 1),
    4096 / Math.max(bounds.widthCm, bounds.lengthCm),
  );
  surface.width = Math.max(1, Math.ceil(bounds.widthCm * scalePxPerCm));
  surface.height = Math.max(1, Math.ceil(bounds.lengthCm * scalePxPerCm));
  const context = surface.getContext('2d');
  if (context) {
    context.scale(scalePxPerCm, scalePxPerCm);
    context.translate(-bounds.xCm, -bounds.yCm);
    paintMulch(context, plan, points, preview);
  }
  return surface;
}
