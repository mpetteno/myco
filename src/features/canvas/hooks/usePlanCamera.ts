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
import { getGardenViewport } from '@/features/canvas/utils/gardenViewport';
import { fitBoundsCamera, panCamera, zoomCamera } from '@/features/canvas/utils/planCamera';
import type { PlanCamera, CanvasPoint, CanvasSize } from '@/features/canvas/utils/planCamera';

type CameraState = { view: PlanCamera; size: CanvasSize };

// How long after a gesture ends a click still belongs to it.
const CLICK_WINDOW_MS = 350;

type Gesture = { view: PlanCamera; center: CanvasPoint; distancePx: number };

// What the gestures read between renders.
type CameraNow = {
  view: PlanCamera | null;
  fit: PlanCamera | null;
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
export type CameraScene = {
  readonly dimensions: SizeCm | null;
  readonly targets: readonly CameraTarget[];
  readonly size: CanvasSize;
  readonly layoutBounds?: RectCm;
};

/** How the camera is driven: the screen's handle, when it has camera controls, and whether a drag pans. */
export type CameraControl = {
  readonly handle: CameraHandle | undefined;
  readonly panning: boolean;
};

/** What a canvas draws with, and what it asks before it acts on a click or commits a drag. */
export type PlanCameraState = {
  readonly view: PlanCamera | null;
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
  readonly update: (next: PlanCamera | null) => void;
  readonly setGesturing: (gesturing: boolean) => void;
  readonly panning: boolean;
};

/** Camera gestures never write plan geometry or enter the plan's undo history. */
export function usePlanCamera(
  { element, stage }: CameraSurface,
  { dimensions, targets, size, layoutBounds }: CameraScene,
  { handle, panning }: CameraControl,
): PlanCameraState {
  const fit = dimensions ? getGardenViewport(dimensions, size, layoutBounds) : null;
  const [camera, setCamera] = useState<CameraState | null>(null);
  const [gesturing, setGesturing] = useState(false);
  const blocked = useRef(false);
  const suppressClickUntil = useRef(0);
  // Preserve the viewed world point when the available canvas changes size.
  const view = camera
    ? panCamera(camera.view, {
        xPx: (size.widthPx - camera.size.widthPx) / 2,
        yPx: (size.heightPx - camera.size.heightPx) / 2,
      })
    : fit;
  // What the gestures read between renders. `update` moves the view here at once, so a second
  // event that arrives before the next render starts from where the first one ended.
  const current = useRef<CameraNow>({ view, fit, size, targets });
  useLayoutEffect(() => {
    current.current = { view, fit, size, targets };
  });
  function update(next: PlanCamera | null) {
    current.current.view = next;
    setCamera(next ? { view: next, size: current.current.size } : null);
  }
  // While drawn, the canvas takes the handle's moves; one drawn again starts fitted.
  useEffect(
    () =>
      handle?.attach((move) => {
        const next = movedCamera(current.current, move);
        if (next !== undefined) update(next);
      }),
    [handle],
  );

  useEffect(() => {
    const surface = element.current;
    if (!surface) return;
    return listenToGestures({ surface, stage, current, blocked, suppressClickUntil, update, setGesturing, panning });
  }, [element, stage, panning]);
  return {
    view,
    gesturing,
    canInteract: () => !panning && !blocked.current && Date.now() >= suppressClickUntil.current,
    canCommit: () => !panning && !blocked.current,
  };
}

// Where a move of the handle takes the camera: null fits the plan, undefined leaves the camera
// where it is (before the canvas has a size, or when the object to centre on is not drawn).
function movedCamera({ view, fit, size, targets }: CameraNow, move: CameraMove): PlanCamera | null | undefined {
  if (!fit || !view) return undefined;
  if (move.action === 'fit') return null;
  if (move.action === 'focus') {
    const target = targets.find((item) => item.id === move.targetId);
    return target && fitBoundsCamera(target, size, view, fit.pixelsPerCm);
  }
  const zoom = move.action === 'zoom-in' ? 1.25 : 0.8;
  return zoomCamera(view, { xPx: size.widthPx / 2, yPx: size.heightPx / 2 }, zoom, fit.pixelsPerCm);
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
function stopEditing({ stage, blocked, suppressClickUntil, setGesturing }: GestureScope): void {
  blocked.current = true;
  suppressClickUntil.current = Date.now() + CLICK_WINDOW_MS;
  // stopDrag fires dragend, so block geometry commits before cancelling it.
  stage.current?.find((node: Konva.Node) => node.draggable()).forEach((node) => node.stopDrag());
  setGesturing(true);
}

function wheelHandler(scope: GestureScope): (event: WheelEvent) => void {
  const { surface, stage, current, blocked, update } = scope;
  return (event) => {
    const { view, fit } = current.current;
    if (!view || !fit || blocked.current || stage.current?.find((node: Konva.Node) => node.isDragging()).length) return;
    event.preventDefault();
    const delta = event.deltaY * wheelUnit(event.deltaMode, current.current.size.heightPx);
    update(
      zoomCamera(
        view,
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
      if (!blocked.current) stopEditing(scope);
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
        gesture.view,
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

// The view, centre and finger spread a touch event starts from.
function touchGesture({ surface, current }: GestureScope, event: TouchEvent): Gesture | null {
  const { view } = current.current;
  if (!view || !event.touches.length) return null;
  const first = canvasPoint(surface, event.touches[0]),
    second = event.touches[1] ? canvasPoint(surface, event.touches[1]) : first;
  return {
    view,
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
  let mouse: { view: PlanCamera; point: CanvasPoint } | null = null;
  return {
    mouseDown(event) {
      if (!panning || event.button !== 0 || !current.current.view) return;
      event.preventDefault();
      event.stopPropagation();
      mouse = { view: current.current.view, point: canvasPoint(surface, event) };
      stopEditing(scope);
    },
    mouseMove(event) {
      if (!mouse) return;
      const next = canvasPoint(surface, event);
      update(panCamera(mouse.view, { xPx: next.xPx - mouse.point.xPx, yPx: next.yPx - mouse.point.yPx }));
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
