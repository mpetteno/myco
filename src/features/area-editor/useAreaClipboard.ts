import { useRef } from 'react';

import { getPastedArea } from '@/domain/layout/areaClipboard';
import type { BedAreaPlan, PlanArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';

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
