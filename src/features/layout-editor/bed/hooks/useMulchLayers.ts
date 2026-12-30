/*
 * The mulch layers of the selected area, and layers laid on several areas at once. See docs/mulch.md,
 * "Layers attached to an area".
 */

import type { MulchCatalogue } from '@/domain/catalogue/mulchCatalogue';
import type { AreaPlan, PlanArea } from '@/domain/layout/areaPlan';
import { availableMaterials, withLaidMulch } from '@/domain/layout/mulchPlan';
import type { LaidMulch } from '@/domain/layout/mulchPlan';
import { mulchLayerActions } from '@/features/layout-editor/area/utils/mulchLayerActions';
import type { MulchLayerActions } from '@/features/layout-editor/area/utils/mulchLayerActions';
import type { BedPlanEvent } from '@/features/layout-editor/bed/utils/bedPlanState';

/** The selected area, the materials on offer, and how an area changes. */
export type MulchLayerOptions = {
  readonly selected: PlanArea | undefined;
  readonly mulchCatalogue: MulchCatalogue | null;
  readonly updateArea: (id: string, values: Partial<PlanArea>) => void;
  readonly plan: AreaPlan;
  /** The editing core's reducer, which records each change as one Undo step. */
  readonly send: (event: BedPlanEvent) => void;
};

/** The edits of the selected area's layers, and laying some on several areas. */
export type BedMulchActions = MulchLayerActions & {
  /** Lays layers on several areas, as one change. */
  readonly layOnAreas: (ids: readonly string[], laid: LaidMulch) => void;
};

/** Changes the mulch of the selected area, or of several. */
export function useMulchLayers(options: MulchLayerOptions): BedMulchActions {
  const { selected, mulchCatalogue, updateArea, plan, send } = options;
  const layers = mulchLayerActions(selected?.mulch ?? [], availableMaterials(mulchCatalogue), (mulch) => {
    if (selected) updateArea(selected.id, { mulch });
  });
  return {
    ...layers,
    layOnAreas: (ids, laid) => {
      const areas = plan.areas.map((area) => {
        const mulch = ids.includes(area.id) ? withLaidMulch(area.mulch, laid) : null;
        return mulch ? { ...area, mulch } : area;
      });
      send({ type: 'planChanged', plan: { ...plan, areas } });
    },
  };
}
