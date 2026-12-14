/*
 * The garden canvas's camera and pan mode, and the reason the last resize was refused. The
 * reason clears when the selection or the bed being resized changes.
 */

import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import type { CameraCommand } from '@/features/layout-editor/camera/utils/planCamera';
import { useChanged } from '@/shared/hooks/useChanged';

/** The camera command, pan mode and refused-resize message of the garden canvas. */
export type GardenCanvasState = {
  readonly cameraCommand: CameraCommand | undefined;
  readonly moveCamera: (action: CameraCommand['action']) => void;
  readonly panning: boolean;
  readonly setPanning: Dispatch<SetStateAction<boolean>>;
  readonly resizeError: string | null;
  readonly setResizeError: Dispatch<SetStateAction<string | null>>;
};

export function useGardenCanvasState(selectedBedId: string | null, resizingBedId: string | null): GardenCanvasState {
  const [cameraCommand, setCameraCommand] = useState<CameraCommand>();
  const [panning, setPanning] = useState(false);
  const [resizeError, setResizeError] = useState<string | null>(null);
  if (useChanged([resizingBedId, selectedBedId])) setResizeError(null);
  function moveCamera(action: CameraCommand['action']) {
    setCameraCommand((previous) => ({
      action,
      targetId: selectedBedId ?? undefined,
      revision: (previous?.revision ?? 0) + 1,
    }));
  }
  return { cameraCommand, moveCamera, panning, setPanning, resizeError, setResizeError };
}
