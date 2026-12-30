/*
 * The camera of a plan drawing: where the plan's origin falls on the canvas in pixels, the
 * scale in pixels per cm, and whether the view is turned a quarter. Zoom, fit and pan return a
 * changed copy and leave the camera given as it is. See docs/planting.md, "Lay out the garden".
 */

import type { RectCm } from '@/domain/layout/geometry';

export type CanvasSize = { widthPx: number; heightPx: number };
export type CanvasPoint = { xPx: number; yPx: number };
export type CanvasCamera = { xPx: number; yPx: number; pixelsPerCm: number; rotationDeg: 0 | 90 };

/** Zooms about `anchor`, between half and 32 times `fitScale`, the scale at which the plan fits. */
export function zoomCamera(camera: CanvasCamera, anchor: CanvasPoint, factor: number, fitScale: number): CanvasCamera {
  const pixelsPerCm = zoomRange(camera.pixelsPerCm * factor, fitScale);
  const ratio = pixelsPerCm / camera.pixelsPerCm;
  return {
    ...camera,
    pixelsPerCm,
    xPx: anchor.xPx - (anchor.xPx - camera.xPx) * ratio,
    yPx: anchor.yPx - (anchor.yPx - camera.yPx) * ratio,
  };
}

/**
 * Centres `bounds` with at least 32 px to spare on each side, keeping the view's rotation. With
 * `fitScale`, the scale stays in the zoom buttons' range, so a later Zoom in never shrinks it.
 */
export function fitBoundsCamera(
  bounds: RectCm,
  size: CanvasSize,
  camera: CanvasCamera,
  fitScale?: number,
): CanvasCamera {
  const turned = camera.rotationDeg === 90;
  const room = Math.min(
    Math.max(1, size.widthPx - 64) / (turned ? bounds.lengthCm : bounds.widthCm),
    Math.max(1, size.heightPx - 64) / (turned ? bounds.widthCm : bounds.lengthCm),
  );
  const scale = fitScale ? zoomRange(room, fitScale) : room;
  const center = { x: bounds.xCm + bounds.widthCm / 2, y: bounds.yCm + bounds.lengthCm / 2 };
  return {
    ...camera,
    pixelsPerCm: scale,
    xPx: size.widthPx / 2 - (turned ? -center.y : center.x) * scale,
    yPx: size.heightPx / 2 - (turned ? center.x : center.y) * scale,
  };
}

/** Whether a canvas of this size has room for the whole of `bounds` at the camera's scale. */
export function holdsBounds(bounds: RectCm, size: CanvasSize, { pixelsPerCm, rotationDeg }: CanvasCamera): boolean {
  const [acrossCm, downCm] = rotationDeg === 90 ? [bounds.lengthCm, bounds.widthCm] : [bounds.widthCm, bounds.lengthCm];
  return acrossCm * pixelsPerCm <= size.widthPx && downCm * pixelsPerCm <= size.heightPx;
}

export function panCamera(camera: CanvasCamera, delta: CanvasPoint): CanvasCamera {
  return { ...camera, xPx: camera.xPx + delta.xPx, yPx: camera.yPx + delta.yPx };
}

// A scale between half and 32 times the scale at which the plan fits.
function zoomRange(pixelsPerCm: number, fitScale: number): number {
  return Math.max(fitScale * 0.5, Math.min(fitScale * 32, pixelsPerCm));
}
