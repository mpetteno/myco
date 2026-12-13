import { useRef } from 'react';

import type { Bed } from '@/features/beds/bed';

import { getPastedArea } from './areaClipboard';
import type { BedAreaPlan, PlanArea } from './areaPlan';

// Lives with the garden so areas can be copied between its bed editors.
export function useAreaClipboard() {
  const copied = useRef<PlanArea | null>(null);
  return {
    copy: (area: PlanArea) => {
      copied.current = structuredClone(area);
    },
    hasCopy: () => copied.current !== null,
    paste: (bed: Bed, plan: BedAreaPlan) => (copied.current ? getPastedArea(copied.current, bed, plan) : null),
  };
}
export type AreaClipboard = ReturnType<typeof useAreaClipboard>;
