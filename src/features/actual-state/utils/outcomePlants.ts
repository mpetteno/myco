/*
 * The plants of a recorded bed that can be given an outcome: the areas that hold some, and those
 * the shortcuts work on, of one area or of the whole bed. A dead plant stands until work takes it
 * out, and nothing more can become of it.
 */

import type { PlanArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { previewPlan } from '@/domain/layout/planPreview';
import type { PatternPoint } from '@/domain/layout/planPreviewRows';
import type { OutcomeLayout, PlantsInArea } from '@/domain/records/plantOutcomes';
import { canHaveOutcome, outcomeLayout } from '@/domain/records/plantOutcomes';
import type { PlantPosition } from '@/features/layout-editor/planting/utils/plantSelection';

import { plantsByCrop, plantsOf } from './plantOutcome';
import type { PickedCrop } from './plantOutcome';

/** An area of the bed that holds plants, with its number in the bed. */
export type OutcomeArea = { readonly area: PlanArea; readonly number: number };

export type OutcomePlants = {
  /** The areas with plants to pick. */
  readonly areas: readonly OutcomeArea[];
  /** The area worked on, with its plants; none for the whole bed. */
  readonly layout: OutcomeLayout | undefined;
  /** Every plant of the bed something can still become of: the living and those at the end of their cycle. */
  readonly points: readonly PatternPoint[];
  /** Those at the end of their cycle, which only a harvest takes. */
  readonly finished: readonly PlantsInArea[];
  /** The dead plants of the bed, which stand and cannot be picked, each by its key. */
  readonly dead: readonly string[];
  /** The plants the shortcuts work on: those of the area, or of the bed. */
  readonly selectable: readonly PlantsInArea[];
  /** The crops of the area, or of the bed. */
  readonly crops: ReadonlyMap<string, PickedCrop>;
};

/** One text for a plant of a bed, to look it up by. */
export const plantKey = ({ areaId, positionId }: PlantPosition): string => `${areaId} ${positionId}`;

/** The plants of `bed`, for shortcuts that work on `areaId` or on the whole bed. */
export function outcomePlants(bed: Bed, areaId: string | undefined): OutcomePlants {
  const planting = previewPlan(bed.areaPlan, bed);
  const layout = areaId ? outcomeLayout(bed, areaId) : undefined;
  const every = planting.points.filter(canHaveOutcome);
  const points = layout?.points ?? every;
  const held = new Set(every.map((point) => point.areaId));
  return {
    areas: (bed.areaPlan?.areas ?? []).flatMap((area, index) =>
      held.has(area.id) ? [{ area, number: index + 1 }] : [],
    ),
    layout,
    points: every,
    finished: plantsOf(every.filter((point) => point.state === 'finished')),
    dead: planting.points.filter((point) => !canHaveOutcome(point)).map(plantKey),
    selectable: plantsOf(points),
    crops: plantsByCrop(points),
  };
}
