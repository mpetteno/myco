/*
 * The camera of a plan drawing: where the plan's origin falls on the canvas in pixels, the
 * scale in pixels per cm, and whether the view is turned a quarter. Zoom, fit and pan return a
 * changed copy and leave the camera given as it is. See docs/planting.md, "Lay out the garden".
 */

import type { RectCm } from '@/domain/layout/geometry';

export type CanvasSize = { widthPx: number; heightPx: number };
export type CanvasPoint = { xPx: number; yPx: number };
export type PlanCamera = { xPx: number; yPx: number; pixelsPerCm: number; rotationDeg: 0 | 90 };

/** Zooms about `anchor`, between half and 32 times `fitScale`, the scale at which the plan fits. */
export function zoomCamera(view: PlanCamera, anchor: CanvasPoint, factor: number, fitScale: number): PlanCamera {
  const pixelsPerCm = zoomRange(view.pixelsPerCm * factor, fitScale);
  const ratio = pixelsPerCm / view.pixelsPerCm;
  return {
    ...view,
    pixelsPerCm,
    xPx: anchor.xPx - (anchor.xPx - view.xPx) * ratio,
    yPx: anchor.yPx - (anchor.yPx - view.yPx) * ratio,
  };
}

/**
 * Centres `bounds` with at least 32 px to spare on each side, keeping the view's rotation. With
 * `fitScale`, the scale stays in the zoom buttons' range, so a later Zoom in never shrinks it.
 */
export function fitBoundsCamera(bounds: RectCm, size: CanvasSize, view: PlanCamera, fitScale?: number): PlanCamera {
  const turned = view.rotationDeg === 90;
  const room = Math.min(
    Math.max(1, size.widthPx - 64) / (turned ? bounds.lengthCm : bounds.widthCm),
    Math.max(1, size.heightPx - 64) / (turned ? bounds.widthCm : bounds.lengthCm),
  );
  const scale = fitScale ? zoomRange(room, fitScale) : room;
  const center = { x: bounds.xCm + bounds.widthCm / 2, y: bounds.yCm + bounds.lengthCm / 2 };
  return {
    ...view,
    pixelsPerCm: scale,
    xPx: size.widthPx / 2 - (turned ? -center.y : center.x) * scale,
    yPx: size.heightPx / 2 - (turned ? center.x : center.y) * scale,
  };
}

export function panCamera(view: PlanCamera, delta: CanvasPoint): PlanCamera {
  return { ...view, xPx: view.xPx + delta.xPx, yPx: view.yPx + delta.yPx };
}

// A scale between half and 32 times the scale at which the plan fits.
function zoomRange(pixelsPerCm: number, fitScale: number): number {
  return Math.max(fitScale * 0.5, Math.min(fitScale * 32, pixelsPerCm));
}
