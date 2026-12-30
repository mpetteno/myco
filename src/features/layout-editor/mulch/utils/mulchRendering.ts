/*
 * Draws the mulch of a bed on a canvas of its own, in cm: each area filled with the colour of
 * its mulch, then a circle of 5 cm radius cleared around
 * every plant. The separate canvas is what lets the clearing show soil without erasing the
 * plants or the grid. A material's colour is that of the look the catalogue gives it now, never
 * read from its name. See docs/mulch.md, "Layers attached to an area".
 */

import { knownByLook } from '@/domain/catalogue/mulchCatalogue';
import type { MaterialLooks, MulchLook, MulchType } from '@/domain/catalogue/mulchCatalogue';
import type { PlanArea } from '@/domain/layout/areaPlan';
import type { SizeCm } from '@/domain/layout/garden';
import type { PointCm } from '@/domain/layout/geometry';
import { MULCH_OPENING_RADIUS_CM } from '@/domain/layout/mulchPlan';
import type { MulchLayer } from '@/domain/layout/mulchPlan';
import { mulchColors, otherMulchColors } from '@/shared/theme/canvasPalette';

// The longest side a surface's own canvas may have: browsers refuse a much larger one.
const MAX_SURFACE_PX = 4096;

// How much of the colour of an area is its top layer's; the rest is of the layer right under it.
const TOP_SHARE = 0.8;

const HEX = 16;

// Red, green and blue in a colour written "#rrggbb".
const channelStarts = [1, 3, 5];

/** How a mulch surface is drawn: the bed it covers, the scale and the looks of the catalogue's materials. */
export type MulchSurfaceView = {
  readonly bed: SizeCm;
  readonly pixelsPerCm: number;
  readonly looks: MaterialLooks;
};

/**
 * The colour of a material as it looks on the ground. What a material is comes first: a living
 * mulch, the cuttings of a green manure and compost have their own. Any other has the colour of
 * its `look`, and one of its own, always the same for that material, when the look is `other`.
 */
export function mulchColor(material: MulchType, look: MulchLook = 'other'): string {
  if (!knownByLook(material)) return ownColor(material);
  if (look !== 'other') return mulchColors[look];
  let hash = 0;
  for (const char of material.id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return otherMulchColors[hash % otherMulchColors.length];
}

/**
 * The colour of an area's mulch: its top layer's, with a little of the one under it; none without
 * mulch. A material the catalogue's `looks` do not name, as while they are read or once it has
 * left the catalogue, is drawn as `other`.
 */
export function layeredMulchColor(layers: readonly MulchLayer[], looks: MaterialLooks): string | undefined {
  const [top, under] = [layers.at(-1), layers.at(-2)];
  if (!top) return undefined;
  const colorOf = ({ material }: MulchLayer) => mulchColor(material, looks.get(material.id));
  return under ? mixed(colorOf(top), colorOf(under)) : colorOf(top);
}

export function paintMulch(
  context: CanvasRenderingContext2D,
  areas: readonly PlanArea[],
  points: readonly PointCm[],
  looks: MaterialLooks,
): void {
  for (const area of areas) {
    const color = layeredMulchColor(area.mulch, looks);
    if (!color) continue;
    context.fillStyle = color;
    context.fillRect(area.xCm, area.yCm, area.widthCm, area.lengthCm);
  }
  // Erase on an isolated surface: overlapping clearances form a union and
  // reveal the soil underneath without erasing plants, the grid or other beds.
  context.globalCompositeOperation = 'destination-out';
  context.beginPath();
  for (const point of points) {
    context.moveTo(point.xCm + MULCH_OPENING_RADIUS_CM, point.yCm);
    context.arc(point.xCm, point.yCm, MULCH_OPENING_RADIUS_CM, 0, Math.PI * 2);
  }
  context.fill();
  context.globalCompositeOperation = 'source-over';
}

export function createMulchSurface(
  areas: readonly PlanArea[],
  points: readonly PointCm[],
  { bed, pixelsPerCm, looks }: MulchSurfaceView,
): HTMLCanvasElement {
  const surface = document.createElement('canvas');
  const scalePxPerCm = Math.min(
    pixelsPerCm * (window.devicePixelRatio || 1),
    MAX_SURFACE_PX / Math.max(bed.widthCm, bed.lengthCm),
  );
  surface.width = Math.max(1, Math.ceil(bed.widthCm * scalePxPerCm));
  surface.height = Math.max(1, Math.ceil(bed.lengthCm * scalePxPerCm));
  const context = surface.getContext('2d');
  if (context) {
    context.scale(scalePxPerCm, scalePxPerCm);
    paintMulch(context, areas, points, looks);
  }
  return surface;
}

// The colour of a material known by what it is.
function ownColor(material: MulchType): string {
  if (material.role === 'green_manure_cuttings') return mulchColors.greenManure;
  return material.role === 'compost' ? mulchColors.compost : mulchColors.living;
}

function mixed(top: string, under: string): string {
  const channels = channelStarts.map((start) => {
    const [over, below] = [top, under].map((color) => Number.parseInt(color.slice(start, start + 2), HEX));
    return Math.round(over * TOP_SHARE + below * (1 - TOP_SHARE))
      .toString(HEX)
      .padStart(2, '0');
  });
  return `#${channels.join('')}`;
}
