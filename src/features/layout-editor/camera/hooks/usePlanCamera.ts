/*
 * The camera of a plan canvas and the gestures that move it: wheel and pinch zoom, pan by mouse
 * or touch, and the fit, focus and zoom commands. A gesture cancels any drag on the canvas; the
 * caller must not commit geometry while `blocked` is set, nor act on a click before
 * `suppressClickUntil`. See docs/areas.md, "Editor".
 */

import type Konva from 'konva';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

import type { BedBounds } from '@/domain/layout/bed';
import type { GardenDimensions } from '@/domain/layout/garden';
import { fitBoundsCamera, panCamera, zoomCamera } from '@/features/layout-editor/camera/utils/planCamera';
import type {
  PlanCamera,
  CameraCommand,
  CanvasPoint,
  CanvasSize,
} from '@/features/layout-editor/camera/utils/planCamera';
import { getGardenViewport } from '@/features/layout-editor/garden/utils/gardenViewport';

type CameraState = { view: PlanCamera; size: CanvasSize };
type Gesture = { view: PlanCamera; center: CanvasPoint; distance: number };

// What the gestures read between renders.
type CameraNow = {
  view: PlanCamera | null;
  fit: PlanCamera | null;
  size: CanvasSize;
  targets: readonly CameraTarget[];
};

type CameraTarget = BedBounds & { id: string };

/** The canvas element that takes the gestures and the stage whose drags they cancel. */
export type CameraSurface = {
  readonly element: RefObject<HTMLDivElement | null>;
  readonly stage: RefObject<Konva.Stage | null>;
};

/** What the camera shows: the plan's size, what focus can centre on, the canvas size and the laid-out part. */
export type CameraScene = {
  readonly dimensions: GardenDimensions | null;
  readonly targets: readonly CameraTarget[];
  readonly size: CanvasSize;
  readonly layoutBounds?: BedBounds;
};

/** How the camera is driven: the last command, whether a drag pans, and whether gestures are on. */
export type CameraControl = {
  readonly command: CameraCommand | undefined;
  readonly panning: boolean;
  readonly enabled?: boolean;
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
  { command, panning, enabled = true }: CameraControl,
): { view: PlanCamera | null; gesturing: boolean; blocked: RefObject<boolean>; suppressClickUntil: RefObject<number> } {
  const fit = dimensions ? getGardenViewport(dimensions, size, layoutBounds) : null;
  const ready = !!fit;
  const [camera, setCamera] = useState<CameraState | null>(null);
  const [gesturing, setGesturing] = useState(false);
  const blocked = useRef(false);
  const suppressClickUntil = useRef(0);
  // Each command applies once. A canvas that mounts again, or comes back from zero size, keeps
  // its view instead of replaying the last command; the one present at mount is already spent.
  const applied = useRef(command?.revision);
  // Preserve the viewed world point when the available canvas changes size.
  const view = camera
    ? panCamera(camera.view, { x: (size.width - camera.size.width) / 2, y: (size.height - camera.size.height) / 2 })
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
  useEffect(() => {
    const { view, fit, size, targets } = current.current;
    if (!command || !fit || !view || command.revision === applied.current) return;
    applied.current = command.revision;
    if (command.action === 'fit') {
      update(null);
      return;
    }
    if (command.action === 'focus') {
      const target = targets.find((item) => item.id === command.targetId);
      if (target) update(fitBoundsCamera(target, size, view, fit.pixelsPerCm));
    } else
      update(
        zoomCamera(
          view,
          { x: size.width / 2, y: size.height / 2 },
          command.action === 'zoom-in' ? 1.25 : 0.8,
          fit.pixelsPerCm,
        ),
      );
  }, [command, ready]);

  useEffect(() => {
    const surface = element.current;
    if (!enabled || !surface) return;
    return listenToGestures({ surface, stage, current, blocked, suppressClickUntil, update, setGesturing, panning });
  }, [element, stage, panning, enabled]);
  return { view, gesturing, blocked, suppressClickUntil };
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
  return { x: client.clientX - rect.left, y: client.clientY - rect.top };
}

// A gesture starts: geometry commits stop, a click right after is ignored and any drag is cancelled.
function stopEditing({ stage, blocked, suppressClickUntil, setGesturing }: GestureScope): void {
  blocked.current = true;
  suppressClickUntil.current = Date.now() + 350;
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
    const delta = event.deltaY * wheelUnit(event.deltaMode, current.current.size.height);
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
      if (!!gesture.distance !== !!next.distance) {
        gesture = next;
        return;
      }
      const zoomed = zoomCamera(
        gesture.view,
        gesture.center,
        gesture.distance ? next.distance / gesture.distance : 1,
        fit.pixelsPerCm,
      );
      update(panCamera(zoomed, { x: next.center.x - gesture.center.x, y: next.center.y - gesture.center.y }));
    },
    touchEnd(event) {
      if (!blocked.current) return;
      event.preventDefault();
      event.stopPropagation();
      gesture = touches(event);
      suppressClickUntil.current = Date.now() + 350;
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
    center: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
    distance: Math.hypot(second.x - first.x, second.y - first.y),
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
      update(panCamera(mouse.view, { x: next.x - mouse.point.x, y: next.y - mouse.point.y }));
    },
    mouseUp() {
      if (!mouse) return;
      mouse = null;
      blocked.current = false;
      setGesturing(false);
      suppressClickUntil.current = Date.now() + 350;
    },
  };
}
