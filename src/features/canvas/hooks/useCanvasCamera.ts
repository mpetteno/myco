/*
 * The camera of a plan canvas and the gestures that move it: wheel and pinch zoom, pan by mouse
 * or touch, and the moves of the screen's camera handle, which the canvas takes while it is
 * drawn. A gesture cancels any drag on the canvas; the canvas commits geometry only when
 * `canCommit()`, and acts on a click only when `canInteract()`, which a click right after a
 * gesture is not. See docs/areas.md, "Editor".
 */

import type Konva from 'konva';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

import type { SizeCm } from '@/domain/layout/garden';
import type { RectCm } from '@/domain/layout/geometry';
import type { CameraHandle, CameraMove } from '@/features/canvas/utils/cameraHandle';
import { fitBoundsCamera, holdsBounds, panCamera, zoomCamera } from '@/features/canvas/utils/canvasCamera';
import type { CanvasCamera, CanvasPoint, CanvasSize } from '@/features/canvas/utils/canvasCamera';
import { fittedCamera } from '@/features/canvas/utils/fittedCamera';

// Where the camera was last placed, on a canvas of which size, and what it was centred on, if anything.
type CameraState = { camera: CanvasCamera; size: CanvasSize; focused?: RectCm };

// How long after a gesture ends a click still belongs to it.
const CLICK_WINDOW_MS = 350;

type Gesture = { camera: CanvasCamera; center: CanvasPoint; distancePx: number };

// What the gestures read between renders.
type CameraNow = {
  camera: CanvasCamera | null;
  fit: CanvasCamera | null;
  size: CanvasSize;
  targets: readonly CameraTarget[];
};

type CameraTarget = RectCm & { id: string };

/** The canvas element that takes the gestures and the stage whose drags they cancel. */
export type CameraSurface = {
  readonly element: RefObject<HTMLDivElement | null>;
  readonly stage: RefObject<Konva.Stage | null>;
};

/** What the camera shows: the plan's size, what focus can centre on, the canvas size and the laid-out part. */
export type CameraFrame = {
  readonly dimensions: SizeCm | null;
  readonly targets: readonly CameraTarget[];
  readonly size: CanvasSize;
  readonly layoutBounds?: RectCm;
};

/** How the camera is driven: the screen's handle, when it has camera controls, and whether a drag pans. */
export type CameraInput = {
  readonly handle: CameraHandle | undefined;
  readonly panning: boolean;
};

/** What a canvas draws with, and what it asks before it acts on a click or commits a drag. */
export type CanvasCameraState = {
  readonly camera: CanvasCamera | null;
  readonly gesturing: boolean;
  /** False while panning, during a gesture and for a moment after one. */
  readonly canInteract: () => boolean;
  /** False while panning and during a gesture. */
  readonly canCommit: () => boolean;
};

// What every gesture handler works with.
type GestureScope = {
  readonly surface: HTMLDivElement;
  readonly stage: RefObject<Konva.Stage | null>;
  readonly current: RefObject<CameraNow>;
  readonly blocked: RefObject<boolean>;
  readonly suppressClickUntil: RefObject<number>;
  readonly update: (next: CanvasCamera | null) => void;
  readonly setGesturing: (gesturing: boolean) => void;
  readonly panning: boolean;
};

/** Camera gestures never write plan geometry or enter the plan's undo history. */
export function useCanvasCamera(
  { element, stage }: CameraSurface,
  { dimensions, targets, size, layoutBounds }: CameraFrame,
  { handle, panning }: CameraInput,
): CanvasCameraState {
  const fit = dimensions ? fittedCamera(dimensions, size, layoutBounds) : null;
  const [placed, setPlaced] = useState<CameraState | null>(null);
  const [gesturing, setGesturing] = useState(false);
  const blocked = useRef(false);
  const suppressClickUntil = useRef(0);
  const camera = placed ? resizedCamera(placed, size, fit) : fit;
  // What the gestures read between renders. `update` moves the camera here at once, so a second
  // event that arrives before the next render starts from where the first one ended.
  const current = useRef<CameraNow>({ camera, fit, size, targets });
  useLayoutEffect(() => {
    current.current = { camera, fit, size, targets };
  });
  function update(next: CanvasCamera | null, focused?: RectCm) {
    current.current.camera = next;
    setPlaced(next ? { camera: next, size: current.current.size, focused } : null);
  }
  // While drawn, the canvas takes the handle's moves; one drawn again starts fitted.
  useEffect(
    () =>
      handle?.attach((move) => {
        const next = movedCamera(current.current, move);
        if (next !== undefined) update(next, focusTarget(current.current, move));
      }),
    [handle],
  );

  useEffect(() => {
    const surface = element.current;
    if (!surface) return;
    return listenToGestures({ surface, stage, current, blocked, suppressClickUntil, update, setGesturing, panning });
  }, [element, stage, panning]);
  return {
    camera,
    gesturing,
    canInteract: () => !panning && !blocked.current && Date.now() >= suppressClickUntil.current,
    canCommit: () => !panning && !blocked.current,
  };
}

// The camera on a canvas of another size: the same point of the plan stays in the middle, and what
// is in focus is fitted again only when the new size would cut it.
function resizedCamera(
  { camera, size: before, focused }: CameraState,
  size: CanvasSize,
  fit: CanvasCamera | null,
): CanvasCamera {
  const moved = panCamera(camera, {
    xPx: (size.widthPx - before.widthPx) / 2,
    yPx: (size.heightPx - before.heightPx) / 2,
  });
  if (!focused || !fit || holdsBounds(focused, size, camera)) return moved;
  return fitBoundsCamera(focused, size, camera, fit.pixelsPerCm);
}

function focusTarget({ targets }: CameraNow, move: CameraMove): CameraTarget | undefined {
  return move.action === 'focus' ? targets.find((item) => item.id === move.targetId) : undefined;
}

// Where a move of the handle takes the camera: null fits the plan, undefined leaves the camera
// where it is (before the canvas has a size, or when the object to centre on is not drawn).
function movedCamera(now: CameraNow, move: CameraMove): CanvasCamera | null | undefined {
  const { camera, fit, size } = now;
  if (!fit || !camera) return undefined;
  if (move.action === 'fit') return null;
  if (move.action === 'focus') {
    const target = focusTarget(now, move);
    return target && fitBoundsCamera(target, size, camera, fit.pixelsPerCm);
  }
  const zoom = move.action === 'zoom-in' ? 1.25 : 0.8;
  return zoomCamera(camera, { xPx: size.widthPx / 2, yPx: size.heightPx / 2 }, zoom, fit.pixelsPerCm);
}

// Adds the wheel, touch and mouse listeners; the cleanup removes them and ends any gesture.
function listenToGestures(scope: GestureScope): () => void {
  const { surface, blocked, setGesturing } = scope;
  const wheel = wheelHandler(scope);
  const { touchStart, touchMove, touchEnd } = touchHandlers(scope);
  const { mouseDown, mouseMove, mouseUp } = mouseHandlers(scope);
  surface.addEventListener('wheel', wheel, { passive: false });
  surface.addEventListener('touchstart', touchStart, { capture: true, passive: false });
  surface.addEventListener('touchmove', touchMove, { capture: true, passive: false });
  surface.addEventListener('touchend', touchEnd, { capture: true, passive: false });
  surface.addEventListener('touchcancel', touchEnd, { capture: true, passive: false });
  surface.addEventListener('mousedown', mouseDown, { capture: true });
  window.addEventListener('mousemove', mouseMove);
  window.addEventListener('mouseup', mouseUp);
  window.addEventListener('blur', mouseUp);
  return () => {
    surface.removeEventListener('wheel', wheel);
    surface.removeEventListener('touchstart', touchStart, { capture: true });
    surface.removeEventListener('touchmove', touchMove, { capture: true });
    surface.removeEventListener('touchend', touchEnd, { capture: true });
    surface.removeEventListener('touchcancel', touchEnd, { capture: true });
    surface.removeEventListener('mousedown', mouseDown, { capture: true });
    window.removeEventListener('mousemove', mouseMove);
    window.removeEventListener('mouseup', mouseUp);
    window.removeEventListener('blur', mouseUp);
    blocked.current = false;
    setGesturing(false);
  };
}

// A point of the page in canvas pixels.
function canvasPoint(surface: HTMLDivElement, client: { clientX: number; clientY: number }): CanvasPoint {
  const rect = surface.getBoundingClientRect();
  return { xPx: client.clientX - rect.left, yPx: client.clientY - rect.top };
}

// A gesture starts: geometry commits stop, a click right after is ignored and any drag is cancelled.
function beginGesture({ stage, blocked, suppressClickUntil, setGesturing }: GestureScope): void {
  blocked.current = true;
  suppressClickUntil.current = Date.now() + CLICK_WINDOW_MS;
  // stopDrag fires dragend, so block geometry commits before cancelling it.
  stage.current?.find((node: Konva.Node) => node.draggable()).forEach((node) => node.stopDrag());
  setGesturing(true);
}

function wheelHandler(scope: GestureScope): (event: WheelEvent) => void {
  const { surface, stage, current, blocked, update } = scope;
  return (event) => {
    const { camera, fit } = current.current;
    if (!camera || !fit || blocked.current || stage.current?.find((node: Konva.Node) => node.isDragging()).length)
      return;
    event.preventDefault();
    const delta = event.deltaY * wheelUnit(event.deltaMode, current.current.size.heightPx);
    update(
      zoomCamera(
        camera,
        canvasPoint(surface, event),
        Math.exp(-Math.max(-160, Math.min(160, delta)) * 0.005),
        fit.pixelsPerCm,
      ),
    );
  };
}

// Pixels per wheel step: lines are 16 px, pages the canvas height, pixels themselves.
function wheelUnit(deltaMode: number, pageHeight: number): number {
  if (deltaMode === 1) return 16;
  return deltaMode === 2 ? pageHeight : 1;
}

// Pinch zoom and two-finger (or Pan mode) panning.
function touchHandlers(
  scope: GestureScope,
): Record<'touchStart' | 'touchMove' | 'touchEnd', (event: TouchEvent) => void> {
  const { current, blocked, suppressClickUntil, update, setGesturing, panning } = scope;
  let gesture: Gesture | null = null;
  const touches = (event: TouchEvent) => touchGesture(scope, event);
  return {
    touchStart(event) {
      if (event.touches.length < 2 && !panning && !blocked.current) return;
      event.preventDefault();
      event.stopPropagation();
      if (!blocked.current) beginGesture(scope);
      gesture = touches(event);
    },
    touchMove(event) {
      if (!blocked.current) return;
      event.preventDefault();
      event.stopPropagation();
      const next = touches(event),
        fit = current.current.fit;
      if (!next || !gesture || !fit) return;
      // Rebase when another finger joins or leaves the gesture.
      if (!!gesture.distancePx !== !!next.distancePx) {
        gesture = next;
        return;
      }
      const zoomed = zoomCamera(
        gesture.camera,
        gesture.center,
        gesture.distancePx ? next.distancePx / gesture.distancePx : 1,
        fit.pixelsPerCm,
      );
      update(
        panCamera(zoomed, { xPx: next.center.xPx - gesture.center.xPx, yPx: next.center.yPx - gesture.center.yPx }),
      );
    },
    touchEnd(event) {
      if (!blocked.current) return;
      event.preventDefault();
      event.stopPropagation();
      gesture = touches(event);
      suppressClickUntil.current = Date.now() + CLICK_WINDOW_MS;
      if (!event.touches.length) {
        blocked.current = false;
        setGesturing(false);
      }
    },
  };
}

// The camera, centre and finger spread a touch event starts from.
function touchGesture({ surface, current }: GestureScope, event: TouchEvent): Gesture | null {
  const { camera } = current.current;
  if (!camera || !event.touches.length) return null;
  const first = canvasPoint(surface, event.touches[0]),
    second = event.touches[1] ? canvasPoint(surface, event.touches[1]) : first;
  return {
    camera,
    center: { xPx: (first.xPx + second.xPx) / 2, yPx: (first.yPx + second.yPx) / 2 },
    distancePx: Math.hypot(second.xPx - first.xPx, second.yPx - first.yPx),
  };
}

// Panning with the mouse while Pan is on.
function mouseHandlers(scope: GestureScope): {
  mouseDown: (event: MouseEvent) => void;
  mouseMove: (event: MouseEvent) => void;
  mouseUp: () => void;
} {
  const { surface, current, blocked, suppressClickUntil, update, setGesturing, panning } = scope;
  let mouse: { camera: CanvasCamera; point: CanvasPoint } | null = null;
  return {
    mouseDown(event) {
      if (!panning || event.button !== 0 || !current.current.camera) return;
      event.preventDefault();
      event.stopPropagation();
      mouse = { camera: current.current.camera, point: canvasPoint(surface, event) };
      beginGesture(scope);
    },
    mouseMove(event) {
      if (!mouse) return;
      const next = canvasPoint(surface, event);
      update(panCamera(mouse.camera, { xPx: next.xPx - mouse.point.xPx, yPx: next.yPx - mouse.point.yPx }));
    },
    mouseUp() {
      if (!mouse) return;
      mouse = null;
      blocked.current = false;
      setGesturing(false);
      suppressClickUntil.current = Date.now() + CLICK_WINDOW_MS;
    },
  };
}
