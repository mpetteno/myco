/*
 * The garden canvas's camera handle and pan mode, and the reason the last resize was refused.
 * The reason clears when the selection or the bed being resized changes.
 */

import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import { useCameraHandle } from '@/features/canvas/hooks/useCanvasCamera';
import type { CameraHandle } from '@/features/canvas/utils/cameraHandle';
import { useChanged } from '@/shared/hooks/useChanged';

/** The camera handle, pan mode and refused-resize message of the garden canvas. */
export type GardenCanvasState = {
  readonly camera: CameraHandle;
  readonly panning: boolean;
  readonly setPanning: Dispatch<SetStateAction<boolean>>;
  readonly resizeError: string | null;
  readonly setResizeError: Dispatch<SetStateAction<string | null>>;
};

export function useGardenCanvasState(selectedBedId: string | null, resizingBedId: string | null): GardenCanvasState {
  const camera = useCameraHandle();
  const [panning, setPanning] = useState(false);
  const [resizeError, setResizeError] = useState<string | null>(null);
  if (useChanged([resizingBedId, selectedBedId])) setResizeError(null);
  return { camera, panning, setPanning, resizeError, setResizeError };
}
