/*
 * Which area of the bed is selected, and whether its frame shows resize handles.
 * See docs/areas.md, "Editor".
 */

import { useState } from 'react';

import type { BedAreaPlan } from '@/domain/layout/areaPlan';

/** The selected area, and whether it is being resized. */
export type AreaSelection = {
  readonly selectedId: string | null;
  /** Selects an area as the plan changes, keeping its handles. */
  readonly setSelectedId: (id: string | null) => void;
  /** Selects an area as the person does, hiding the handles of another. */
  readonly selectArea: (id: string | null) => void;
  readonly setResizingId: (id: string | null) => void;
  readonly resizing: boolean;
  readonly setResizing: (active: boolean) => void;
};

/** Starts on the area named by initialAreaId when the first plan has it, otherwise on none. */
export function useAreaSelection(initial: BedAreaPlan, plan: BedAreaPlan, initialAreaId?: string): AreaSelection {
  const [selectedId, setSelectedId] = useState<string | null>(
    () => initial.areas.find((area) => area.id === initialAreaId)?.id ?? null,
  );
  const [resizingId, setResizingId] = useState<string | null>(null);
  const resizing = !!resizingId && resizingId === selectedId && plan.areas.some((area) => area.id === resizingId);
  function selectArea(id: string | null) {
    if (id !== selectedId) setResizingId(null);
    setSelectedId(id);
  }

  return {
    selectedId,
    setSelectedId,
    selectArea,
    setResizingId,
    resizing,
    setResizing: (active: boolean) => setResizingId(active ? selectedId : null),
  };
}
