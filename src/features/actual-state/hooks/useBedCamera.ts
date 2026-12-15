/*
 * The camera requests of a read-only bed: pan mode, and fit, focus and zoom commands sent to the
 * canvas. Each command carries a new revision, so repeating one moves the camera again.
 */

import { useState } from 'react';

import type { CameraCommand } from '@/features/layout-editor/camera/utils/planCamera';

/** Pan mode and the last camera command, with the ways to change them. */
export type BedCamera = {
  readonly panning: boolean;
  readonly setPanning: (panning: boolean) => void;
  readonly command: CameraCommand | undefined;
  readonly move: (action: CameraCommand['action'], targetId: string | undefined) => void;
};

/** Holds the pan mode and the commands for one bed canvas. */
export function useBedCamera(): BedCamera {
  const [panning, setPanning] = useState(false);
  const [command, setCommand] = useState<CameraCommand>();

  function move(action: CameraCommand['action'], targetId: string | undefined) {
    setCommand((previous) => ({ action, targetId, revision: (previous?.revision ?? 0) + 1 }));
  }

  return { panning, setPanning, command, move };
}
