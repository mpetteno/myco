/*
 * One copied area, kept by the garden editor so it can be pasted into any bed of that garden.
 * The copy is lost when the editor unmounts, and draws the Paste actions of every bed editor at once.
 * See docs/planting.md, "Lay out the garden".
 */

import { pastedArea } from '@/domain/layout/areaClipboard';
import type { AreaPlan, PlanArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { useClipboard } from '@/shared/hooks/useClipboard';

/** Copying an area and pasting it into a bed. */
export type AreaClipboard = {
  copy: (area: PlanArea) => void;
  hasCopy: boolean;
  /** The area as it would be pasted, or null when there is no copy or the bed cannot take it. */
  paste: (bed: Bed, plan: AreaPlan) => PlanArea | null;
};

/** Lives with the garden so areas can be copied between its bed editors. */
export function useAreaClipboard(): AreaClipboard {
  const { copied, copy } = useClipboard<PlanArea>();
  return {
    copy,
    hasCopy: copied !== null,
    paste: (bed: Bed, plan: AreaPlan) => (copied ? pastedArea(copied, bed, plan) : null),
  };
}
