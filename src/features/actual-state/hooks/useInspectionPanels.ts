/*
 * The Actual state page's panels and garden selection: the side panel or sheet that is open,
 * the selected bed or composter, the camera and the seedbed crop. All of it starts afresh when
 * another record, kind of inspection, day or view is shown (a refresh of the same one keeps it);
 * a composter opened from the phone recap opens again.
 */

import { useRef, useState } from 'react';
import type { Dispatch, RefObject, SetStateAction } from 'react';

import type { CameraCommand } from '@/features/layout-editor/camera/utils/planCamera';
import { useChanged } from '@/shared/hooks/useChanged';

/** The side panel or sheet the page shows. */
export type InspectionPanel = 'summary' | 'settings' | 'more' | 'composter' | 'add-composter' | 'edit-composter';

/** The page's panel and selection, with their setters. */
export type InspectionPanels = {
  readonly panel: InspectionPanel | undefined;
  readonly setPanel: Dispatch<SetStateAction<InspectionPanel | undefined>>;
  readonly selected: string | null;
  readonly setSelected: (id: string | null) => void;
  readonly seedbedCrop: string | undefined;
  readonly setSeedbedCrop: (key: string | undefined) => void;
  readonly removeError: string | null;
  readonly setRemoveError: (error: string | null) => void;
  readonly command: CameraCommand | undefined;
  readonly setCommand: Dispatch<SetStateAction<CameraCommand | undefined>>;
  readonly panning: boolean;
  readonly setPanning: (panning: boolean) => void;
  /** The id a composter being added will get. */
  readonly newComposterId: RefObject<string | null>;
};

/** Holds the page's panel and selection; a change in any of `scene` starts them afresh. */
export function useInspectionPanels(
  scene: readonly unknown[],
  directComposterId: string | undefined,
): InspectionPanels {
  const [seedbedCrop, setSeedbedCrop] = useState<string>();
  const [selected, setSelected] = useState<string | null>(directComposterId ?? null);
  const [panel, setPanel] = useState<InspectionPanel | undefined>(directComposterId ? 'composter' : undefined);
  const newComposterId = useRef<string>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [command, setCommand] = useState<CameraCommand>();
  const [panning, setPanning] = useState(false);
  if (useChanged([...scene, directComposterId])) {
    setSeedbedCrop(undefined);
    setSelected(directComposterId ?? null);
    setPanning(false);
    setCommand(undefined);
    setPanel(directComposterId ? 'composter' : undefined);
    setRemoveError(null);
  }
  return {
    panel,
    setPanel,
    selected,
    setSelected,
    seedbedCrop,
    setSeedbedCrop,
    removeError,
    setRemoveError,
    command,
    setCommand,
    panning,
    setPanning,
    newComposterId,
  };
}
