/*
 * What the garden editor shows: the selected bed, the bed being resized, the bed open in its
 * editor with the advice it was opened for, the open panel and whether the draft history is open.
 */

import { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import type { GardenPanel } from '@/features/layout-editor/garden/types/gardenPanel';

/** The area and day a bed was opened for from the advice panel. */
export type BedAdvice = { areaId?: string; date: string };

/** The editor's view state and its setters. */
export type GardenView = {
  readonly selectedBedId: string | null;
  readonly setSelectedBedId: Dispatch<SetStateAction<string | null>>;
  readonly resizingBedId: string | null;
  readonly setResizingBedId: Dispatch<SetStateAction<string | null>>;
  readonly editingBedId: string | null;
  readonly setEditingBedId: Dispatch<SetStateAction<string | null>>;
  readonly bedAdvice: BedAdvice | undefined;
  readonly setBedAdvice: Dispatch<SetStateAction<BedAdvice | undefined>>;
  readonly panel: GardenPanel | null;
  readonly setPanel: Dispatch<SetStateAction<GardenPanel | null>>;
  readonly historyOpen: boolean;
  readonly setHistoryOpen: Dispatch<SetStateAction<boolean>>;
};

export function useGardenView(initialBedId: string | null): GardenView {
  const [selectedBedId, setSelectedBedId] = useState<string | null>(initialBedId);
  const [resizingBedId, setResizingBedId] = useState<string | null>(null);
  const [panel, setPanel] = useState<GardenPanel | null>(null);
  const [bedAdvice, setBedAdvice] = useState<BedAdvice>();
  const [editingBedId, setEditingBedId] = useState<string | null>(initialBedId);
  const [historyOpen, setHistoryOpen] = useState(false);
  return {
    selectedBedId,
    setSelectedBedId,
    resizingBedId,
    setResizingBedId,
    editingBedId,
    setEditingBedId,
    bedAdvice,
    setBedAdvice,
    panel,
    setPanel,
    historyOpen,
    setHistoryOpen,
  };
}
