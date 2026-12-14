import { useRef } from 'react';

import { getPastedArea } from '@/domain/layout/areaClipboard';
import type { BedAreaPlan, PlanArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';

/** Copying an area and pasting it into a bed. */
export type AreaClipboard = {
  copy: (area: PlanArea) => void;
  hasCopy: () => boolean;
  /** The area as it would be pasted, or null when there is no copy or the bed cannot take it. */
  paste: (bed: Bed, plan: BedAreaPlan) => PlanArea | null;
};
// Lives with the garden so areas can be copied between its bed editors.
export function useAreaClipboard(): AreaClipboard {
  const copied = useRef<PlanArea | null>(null);
  return {
    copy: (area: PlanArea) => {
      copied.current = structuredClone(area);
    },
    hasCopy: () => copied.current !== null,
    paste: (bed: Bed, plan: BedAreaPlan) => (copied.current ? getPastedArea(copied.current, bed, plan) : null),
  };
}
