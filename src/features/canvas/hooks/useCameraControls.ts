/*
 * The camera of a canvas as its screen holds it: one handle for as long as the screen is drawn,
 * and whether a drag pans the view. A screen whose pan has rules of its own (Add area or Resize
 * stops it, another garden resets it) keeps the flag itself and makes only the handle.
 */

import { useState } from 'react';

import { cameraHandle } from '@/features/canvas/utils/cameraHandle';
import type { CameraHandle } from '@/features/canvas/utils/cameraHandle';

/** What the camera controls and the canvas take: the handle, whether a drag pans, and Pan's action. */
export type CameraControls = {
  readonly handle: CameraHandle;
  readonly panning: boolean;
  readonly togglePan: () => void;
};

/** One camera handle for as long as the screen is drawn. */
export function useCameraHandle(): CameraHandle {
  const [handle] = useState(cameraHandle);
  return handle;
}

/** A camera handle and a pan flag with no rules of their own. */
export function useCameraControls(): CameraControls {
  const handle = useCameraHandle();
  const [panning, setPanning] = useState(false);
  return { handle, panning, togglePan: () => setPanning(!panning) };
}
