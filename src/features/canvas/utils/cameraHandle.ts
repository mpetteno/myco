/*
 * A canvas's camera handle. The screen that draws a canvas makes one and presses its moves; the
 * canvas, while it is drawn, attaches to it and carries them out. A move is a call, so nothing is
 * kept: a canvas drawn again, or attached later, starts from its own view. See docs/areas.md,
 * "Editor".
 */

const wholeViewMoves = ['fit', 'zoom-in', 'zoom-out'] as const;

/** One move of the camera: fit the plan, centre on one object, or zoom about the middle. */
export type CameraMove =
  | { readonly action: (typeof wholeViewMoves)[number] }
  | { readonly action: 'focus'; readonly targetId: string | undefined };

/** Carries out a move, from where the camera is when it is called. */
export type CameraCanvas = (move: CameraMove) => void;

/** What a screen moves its canvas's camera with, and how the canvas drawn takes the moves. */
export type CameraHandle = {
  readonly fit: () => void;
  /** Centres on the object with this id, when the canvas draws one. */
  readonly focus: (id: string | undefined) => void;
  readonly zoomIn: () => void;
  readonly zoomOut: () => void;
  /** Called by the canvas while it is drawn; what it returns detaches that canvas only. */
  readonly attach: (canvas: CameraCanvas) => () => void;
};

/** A handle with no canvas attached yet. */
export function cameraHandle(): CameraHandle {
  let attached: CameraCanvas | undefined;
  const move = (next: CameraMove) => attached?.(next);
  return {
    fit: () => move({ action: 'fit' }),
    focus: (targetId) => move({ action: 'focus', targetId }),
    zoomIn: () => move({ action: 'zoom-in' }),
    zoomOut: () => move({ action: 'zoom-out' }),
    attach: (canvas) => {
      attached = canvas;
      return () => {
        if (attached === canvas) attached = undefined;
      };
    },
  };
}
